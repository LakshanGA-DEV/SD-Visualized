// Reads Python source and builds a syntax tree. Covers the part of Python the lessons and the playground need.

export class PySyntaxError extends Error {
  constructor(msg: string, public line: number, public kind = 'SyntaxError') { super(msg) }
}
export type FPart = string | { e: Expr; conv: string; spec: FPart[] | null; src: string }
export interface Comp { target: Expr; iter: Expr; ifs: Expr[] }
export interface Param { name: string; def: Expr | null; kind: 'pos' | 'star' | 'kw' | 'dstar' }
export type Pat =
  | { t: 'plit'; e: Expr } | { t: 'pcap'; id: string | null } | { t: 'pstar'; id: string | null } | { t: 'pseq'; items: Pat[] } | { t: 'pmap'; items: [Expr, Pat][]; rest: string | null }
  | { t: 'pcls'; f: Expr; args: Pat[]; kw: [string, Pat][] } | { t: 'por'; alts: Pat[] } | { t: 'pas'; p: Pat; id: string }
export type Expr =
  | { t: 'num'; v: number | bigint; float: boolean }
  | { t: 'str'; v: string } | { t: 'bytes'; v: number[] } | { t: 'fstr'; parts: FPart[] }
  | { t: 'const'; v: null | boolean }
  | { t: 'name'; id: string; line: number }
  | { t: 'list' | 'tuple' | 'set'; items: Expr[] }
  | { t: 'dict'; items: [Expr | null, Expr][] }
  | { t: 'comp'; kind: 'list' | 'set' | 'dict' | 'gen'; el: Expr; val: Expr | null; gens: Comp[] }
  | { t: 'attr'; o: Expr; n: string; line: number }
  | { t: 'index'; o: Expr; i: Expr; line: number }
  | { t: 'slice'; a: Expr | null; b: Expr | null; c: Expr | null }
  | { t: 'call'; f: Expr; args: Expr[]; kw: [string | null, Expr][]; line: number }
  | { t: 'star'; e: Expr }
  | { t: 'un'; op: string; e: Expr } | { t: 'bin'; op: string; a: Expr; b: Expr; line: number }
  | { t: 'cmp'; first: Expr; rest: [string, Expr][] }
  | { t: 'bool'; op: 'and' | 'or'; a: Expr; b: Expr }
  | { t: 'if'; c: Expr; a: Expr; b: Expr }
  | { t: 'lambda'; params: Param[]; body: Expr }
  | { t: 'walrus'; id: string; e: Expr }
  | { t: 'yield'; e: Expr | null; from: boolean }
export type Stmt = { line: number } & (
  | { t: 'expr'; e: Expr } | { t: 'assign'; targets: Expr[]; e: Expr } | { t: 'aug'; target: Expr; op: string; e: Expr } | { t: 'ann'; target: Expr; e: Expr | null }
  | { t: 'if'; c: Expr; a: Stmt[]; b: Stmt[] } | { t: 'while'; c: Expr; a: Stmt[]; b: Stmt[] } | { t: 'for'; target: Expr; iter: Expr; a: Stmt[]; b: Stmt[] }
  | { t: 'def'; name: string; params: Param[]; body: Stmt[]; decos: Expr[]; gen: boolean; pos: number }
  | { t: 'class'; name: string; bases: Expr[]; body: Stmt[]; decos: Expr[] }
  | { t: 'return'; e: Expr | null } | { t: 'raise'; e: Expr | null; from: Expr | null } | { t: 'del'; targets: Expr[] } | { t: 'assert'; c: Expr; m: Expr | null }
  | { t: 'try'; body: Stmt[]; handlers: { type: Expr | null; name: string | null; body: Stmt[]; line: number }[]; orelse: Stmt[]; final: Stmt[] }
  | { t: 'match'; e: Expr; cases: { pat: Pat; guard: Expr | null; body: Stmt[]; line: number }[] }
  | { t: 'with'; items: { e: Expr; as: Expr | null }[]; body: Stmt[] }
  | { t: 'import'; names: [string, string][] } | { t: 'from'; mod: string; names: [string, string][] }
  | { t: 'global' | 'nonlocal'; names: string[] } | { t: 'pass' | 'break' | 'continue' })

interface Tok { k: 'num' | 'str' | 'name' | 'op' | 'nl' | 'in' | 'out' | 'end'; v: string; line: number; e?: Expr }
const KEYWORDS = new Set('False None True and as assert break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '))
const OPS = ['**=', '//=', '>>=', '<<=', '...', '**', '//', '>>', '<<', '<=', '>=', '==', '!=', '->', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', ':=', '+', '-', '*', '/', '%', '(', ')', '[', ']', '{', '}', ',', ':', '.', ';', '=', '<', '>', '&', '|', '^', '~', '@']
const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '0': '\0', a: '\x07', b: '\b', f: '\f', v: '\v', '\n': '' }

function unescape(s: string, line: number): string {
  return s.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[0-7]{1,3}|[\s\S])/g, (all, c: string) => {
    if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8))
    if (c.length > 1) { const n = parseInt(c.slice(1), 16); if (n > 0x10ffff) throw new PySyntaxError('unknown character in string', line); return String.fromCodePoint(n) }
    return ESC[c] ?? all
  })
}

/** Splits the inside of an f-string into plain text and expressions. */
export function parseF(src: string, raw: boolean, line: number): FPart[] {
  const out: FPart[] = []
  let buf = '', i = 0
  const flush = () => { if (buf) out.push(raw ? buf : unescape(buf, line)); buf = '' }
  while (i < src.length) {
    const c = src[i]
    if ((c === '{' || c === '}') && src[i + 1] === c) { buf += c; i += 2; continue }
    if (c === '}') throw new PySyntaxError("f-string: single '}' is not allowed", line)
    if (c !== '{') { buf += c; i++; continue }
    flush()
    let j = i + 1, depth = 0, q = ''
    for (; j < src.length; j++) {
      const d = src[j]
      if (q) { if (d === '\\') j++; else if (d === q) q = ''; continue }
      if (d === '"' || d === "'") q = d
      else if ('([{'.includes(d)) depth++
      else if (depth && ')]}'.includes(d)) depth--
      else if (!depth && (d === '}' || d === ':' || (d === '!' && src[j + 1] !== '='))) break
    }
    if (j >= src.length) throw new PySyntaxError("f-string: expecting '}'", line)
    let text = src.slice(i + 1, j), conv = '', spec: FPart[] | null = null, dbg = ''
    if (/[^=!<>]=\s*$/.test(text)) { dbg = text; text = text.replace(/=\s*$/, '') }
    if (!text.trim()) throw new PySyntaxError("f-string: valid expression required before '}'", line)
    if (src[j] === '!') { conv = src[j + 1]; j += 2 }
    if (src[j] === ':') {
      let k = j + 1, d2 = 0
      for (; k < src.length; k++) { if (src[k] === '{') d2++; else if (src[k] === '}') { if (!d2) break; d2-- } }
      spec = parseF(src.slice(j + 1, k), raw, line); j = k
    }
    if (src[j] !== '}') throw new PySyntaxError("f-string: expecting '}'", line)
    if (dbg) { out.push(dbg); if (!conv && !spec) conv = 'r' }
    out.push({ e: parseExpr(text.trim(), line), conv, spec, src: text.trim() })
    i = j + 1
  }
  flush()
  return out
}

/** Finds the closing quote. Quotes inside {…} of an f-string do not end it. */
function endOfString(s: string, from: number, q: string, f: boolean): number {
  let depth = 0, inner = ''
  for (let i = from; i < s.length; i++) {
    const c = s[i]
    if (c === '\\') { i++; continue }
    if (f && depth) {
      if (inner) { if (c === inner) inner = ''; continue }
      if (c === '}') { depth--; continue }
      if (c === '{') { depth++; continue }
      if ((c === '"' || c === "'") && c !== q[0]) { inner = c; continue }
    }
    if (s.startsWith(q, i)) return i
    if (f && c === '{') { if (s[i + 1] === '{') i++; else depth++ }
    if (q.length === 1 && c === '\n') return -1
  }
  return -1
}

function tokenize(src: string, comments: Map<number, string> | null, base = 1): Tok[] {
  const toks: Tok[] = [], stack = [0]
  let i = 0, line = base, paren = 0, fresh = true
  const open: { c: string; line: number }[] = []
  const fail = (m: string): never => { throw new PySyntaxError(m, line) }
  while (i < src.length) {
    if (fresh && !paren) {
      let w = 0, j = i
      while (src[j] === ' ' || src[j] === '\t') { w += src[j] === '\t' ? 8 - (w % 8) : 1; j++ }
      if (src[j] === '\n' || src[j] === '#' || j >= src.length) {
        if (src[j] === '#') { const e = src.indexOf('\n', j), z = e < 0 ? src.length : e; comments?.set(line, src.slice(j, z)); j = z }
        i = j + 1; line++; continue
      }
      i = j; fresh = false
      if (w > stack[stack.length - 1]) { stack.push(w); toks.push({ k: 'in', v: '', line }) }
      while (w < stack[stack.length - 1]) { stack.pop(); toks.push({ k: 'out', v: '', line }) }
      if (w !== stack[stack.length - 1]) throw new PySyntaxError('unindent does not match any outer indentation level', line, 'IndentationError')
    }
    const c = src[i]
    if (c === '\n') { if (!paren) { toks.push({ k: 'nl', v: '\n', line }); fresh = true } i++; line++; continue }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue }
    if (c === '\\' && src[i + 1] === '\n') { i += 2; line++; continue }
    if (c === '#') { const e = src.indexOf('\n', i), z = e < 0 ? src.length : e; comments?.set(line, src.slice(i, z)); i = z; continue }
    const m = /^([fFrRbB]{0,2})('''|"""|'|")/.exec(src.slice(i, i + 5))
    if (m) {
      const pre = m[1].toLowerCase(), q = m[2], from = i + m[0].length, f = pre.includes('f'), r = pre.includes('r'), end = endOfString(src, from, q, f)
      if (end < 0) fail(q.length === 3 ? `unterminated triple-quoted string literal (detected at line ${src.split('\n').length})` : `unterminated ${f ? 'f-string' : 'string'} literal (detected at line ${line})`)
      const body = src.slice(from, end), at = line
      let e: Expr
      if (f) e = { t: 'fstr', parts: parseF(body, r, line) }
      else if (pre.includes('b')) e = { t: 'bytes', v: Array.from(r ? body : unescape(body, line), ch => ch.charCodeAt(0)) }
      else e = { t: 'str', v: r ? body : unescape(body, line) }
      toks.push({ k: 'str', v: '', line: at, e }); line += body.split('\n').length - 1; i = end + q.length; continue
    }
    const n = /^(0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(\d[\d_]*)?\.?\d[\d_]*\.?(?!\.)([eE][+-]?\d+)?)/.exec(src.slice(i, i + 80))
    if (n && /[\d.]/.test(c) && /\d/.test(n[0]) && (c !== '.' || /\d/.test(src[i + 1] ?? ''))) {
      if (/[\p{L}_]/u.test(src[i + n[0].length] ?? '') && !/^(?:if|or|and|in|is|else|for|not)\b/.test(src.slice(i + n[0].length))) fail(/^[jJ](?![\p{L}\p{N}_])/u.test(src.slice(i + n[0].length)) ? 'complex numbers are not available in this Python' : 'invalid decimal literal')
      if (/^0\d*[1-9]/.test(n[0]) && /^\d+$/.test(n[0])) fail('leading zeros in decimal integer literals are not permitted; use an 0o prefix for octal integers')
      const s = n[0].replace(/_/g, ''), hex = /^0[xXbBoO]/.test(s), float = !hex && /[.eE]/.test(s)
      const big = float ? 0n : BigInt(s.toLowerCase())
      toks.push({ k: 'num', v: s, line, e: { t: 'num', float, v: float ? Number(s) : big <= 9007199254740991n ? Number(big) : big } }); i += n[0].length; continue
    }
    const id = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i, i + 80))
    if (id) { toks.push({ k: 'name', v: id[0], line }); i += id[0].length; continue }
    const op = OPS.find(o => src.startsWith(o, i)) ?? fail(`invalid character '${c}'`)
    if ('([{'.includes(op)) { paren++; open.push({ c: op, line }) }
    if (')]}'.includes(op)) { const o = open.pop(); if (--paren < 0 || !o) fail(`unmatched '${op}'`); else if ('([{'.indexOf(o.c) !== ')]}'.indexOf(op)) fail(`closing parenthesis '${op}' does not match opening parenthesis '${o.c}'${o.line === line ? '' : ` on line ${o.line}`}`) }
    toks.push({ k: 'op', v: op, line }); i += op.length
  }
  if (paren) throw new PySyntaxError(`'${open[open.length - 1].c}' was never closed`, open[open.length - 1].line)
  if (toks.length && toks[toks.length - 1].k !== 'nl') toks.push({ k: 'nl', v: '\n', line })
  while (stack.length > 1) { stack.pop(); toks.push({ k: 'out', v: '', line }) }
  toks.push({ k: 'end', v: 'end of file', line })
  return toks
}

class Parser {
  i = 0
  private gens: boolean[] = [false]
  private loops = 0
  constructor(private toks: Tok[]) {}
  get p(): Tok { return this.toks[this.i] }
  is(v: string) { const t = this.p; return (t.k === 'op' || t.k === 'name') && t.v === v }
  eat(v: string) { if (this.is(v)) { this.i++; return true } return false }
  fail(m = 'invalid syntax'): never { throw new PySyntaxError(m, this.p.line) }
  need(v: string) { if (this.eat(v)) return; if (v === ':' && this.is('=')) this.fail("invalid syntax. Maybe you meant '==' or ':=' instead of '='?"); if (')]}'.includes(v) && (this.p.k === 'num' || this.p.k === 'str' || (this.p.k === 'name' && !KEYWORDS.has(this.p.v)))) this.fail('invalid syntax. Perhaps you forgot a comma?'); this.fail(`expected '${v}'`) }
  name(): string { const t = this.p; if (t.k !== 'name' || KEYWORDS.has(t.v)) this.fail('expected a name'); this.i++; return t.v }

  file(): Stmt[] { const out: Stmt[] = []; while (this.p.k !== 'end') { if (this.p.k === 'in') this.indent(); out.push(...this.stmt()) } return out }
  indent(m = 'unexpected indent'): never { throw new PySyntaxError(m, this.p.line, 'IndentationError') }
  block(after = 'the colon', from = 0): Stmt[] {
    this.need(':')
    if (this.p.k !== 'nl') return this.simple()
    this.i++
    if ((this.p.k as Tok['k']) !== 'in') this.indent(`expected an indented block after ${after}${from ? ` on line ${from}` : ''}`)
    this.i++
    const out: Stmt[] = []
    while ((this.p.k as Tok['k']) !== 'out') { if ((this.p.k as Tok['k']) === 'end') break; if ((this.p.k as Tok['k']) === 'in') this.indent(); out.push(...this.stmt()) }
    if ((this.p.k as Tok['k']) === 'out') this.i++
    return out
  }
  simple(): Stmt[] {
    const out = [this.small()]
    while (this.eat(';')) { if (this.p.k === 'nl') break; out.push(this.small()) }
    if (this.p.k !== 'nl') this.fail()
    this.i++
    return out
  }
  stmt(): Stmt[] {
    const line = this.p.line, w = this.p.k === 'name' ? this.p.v : ''
    if (this.is('@')) {
      const decos: Expr[] = []
      while (this.eat('@')) { decos.push(this.expr()); if (this.p.k !== 'nl') this.fail(); this.i++ }
      const [s] = this.stmt()
      if (s.t !== 'def' && s.t !== 'class') this.fail('expected a function or class after the decorator')
      else s.decos = decos
      return [s]
    }
    if (w === 'if') { this.i++; return [this.ifRest(line)] }
    if (w === 'while') { this.i++; const c = this.namedExpr(), a = this.loop("'while' statement", line); return [{ t: 'while', line, c, a, b: this.orElse() }] }
    if (w === 'for') { this.i++; const target = this.targets(); this.need('in'); const iter = this.exprList(), a = this.loop("'for' statement", line); return [{ t: 'for', line, target, iter, a, b: this.orElse() }] }
    if (w === 'async' && this.toks[this.i + 1].k === 'name') this.fail('async and await are not available in this Python')
    if (w === 'match') { const m = this.match(line); if (m) return [m] }
    if (w === 'def') {
      this.i++
      const name = this.name()
      this.typeParams()
      this.need('(')
      const params = this.params(')')
      this.need(')')
      if (this.eat('->')) this.expr()
      this.gens.push(false)
      const loops = this.loops, pos = this.posOnly
      this.loops = 0
      const body = this.block('function definition', line)
      this.loops = loops
      return [{ t: 'def', line, name, params, body, decos: [], gen: this.gens.pop()!, pos }]
    }
    if (w === 'class') {
      this.i++
      const name = this.name(), bases: Expr[] = []
      this.typeParams()
      if (this.eat('(')) { while (!this.is(')')) { if (this.p.k === 'name' && this.toks[this.i + 1].v === '=') { const k = this.name(); this.i++; const v = this.expr(); if (k !== 'metaclass' || v.t !== 'name' || v.id !== 'ABCMeta') this.fail(`'${k}=' in a class header is not available here`) } else bases.push(this.expr()); if (!this.eat(',')) break } this.need(')') }
      return [{ t: 'class', line, name, bases, body: this.block('class definition', line), decos: [] }]
    }
    if (w === 'try') {
      this.i++
      const body = this.block("'try' statement", line), handlers: Extract<Stmt, { t: 'try' }>['handlers'] = []
      while (this.is('except')) {
        const l = this.p.line; this.i++
        let type: Expr | null = null, name: string | null = null
        if (!this.is(':')) { type = this.expr(); if (this.eat('as')) name = this.name() }
        handlers.push({ type, name, body: this.block("'except' statement", l), line: l })
      }
      const orelse = this.orElse(), l2 = this.p.line, final = this.eat('finally') ? this.block("'finally' statement", l2) : []
      if (!handlers.length && !final.length) this.fail("expected 'except' or 'finally' block")
      return [{ t: 'try', line, body, handlers, orelse, final }]
    }
    if (w === 'with') {
      this.i++
      const items: { e: Expr; as: Expr | null }[] = []
      const one = () => { const e = this.expr(); items.push({ e, as: this.eat('as') ? this.unary() : null }) }, start = this.i
      let grouped = false
      if (this.eat('(')) { try { do { if (this.is(')')) break; one() } while (this.eat(',')); grouped = this.eat(')') && this.is(':') } catch { grouped = false } } // with (a as b, c as d):
      if (!grouped) { this.i = start; items.length = 0; do one(); while (this.eat(',')) }
      return [{ t: 'with', line, items, body: this.block("'with' statement", line) }]
    }
    return this.simple()
  }
  ifRest(line: number, word = 'if'): Stmt {
    const c = this.namedExpr(), a = this.block(`'${word}' statement`, line), l = this.p.line
    if (this.eat('elif')) return { t: 'if', line, c, a, b: [this.ifRest(l, 'elif')] }
    return { t: 'if', line, c, a, b: this.orElse() }
  }
  private orElse(): Stmt[] { const l = this.p.line; return this.eat('else') ? this.block("'else' statement", l) : [] }
  private loop(what: string, line: number): Stmt[] { this.loops++; const b = this.block(what, line); this.loops--; return b }
  /** def f[T](x: T) and class Box[T]: the part in brackets only matters to type checkers. */
  private typeParams() { if (this.eat('[')) { let d = 1; while (d && this.p.k !== 'end') { if (this.is('[')) d++; else if (this.is(']')) d--; this.i++ } } }

  // ---- match. It is only a keyword when a block with "case" follows, so names such as match = 3 keep working.
  private match(line: number): Stmt | null {
    const start = this.i
    this.i++
    let e: Expr
    try { e = this.exprList() } catch { this.i = start; return null }
    if (!this.is(':') || this.toks[this.i + 1].k !== 'nl' || this.toks[this.i + 2].k !== 'in' || this.toks[this.i + 3].v !== 'case') { this.i = start; return null }
    this.i += 3
    const cases: Extract<Stmt, { t: 'match' }>['cases'] = []
    while (this.is('case')) {
      const l = this.p.line
      this.i++
      const first = this.patStar(), items = [first]
      let many = first.t === 'pstar'
      while (this.eat(',')) { many = true; if (this.is(':') || this.is('if')) break; items.push(this.patStar()) }
      const pat: Pat = many ? { t: 'pseq', items } : first
      cases.push({ pat, guard: this.eat('if') ? this.namedExpr() : null, body: this.block("'case' statement", l), line: l })
    }
    if (this.p.k !== 'out') this.fail("expected 'case'")
    this.i++
    return { t: 'match', line, e, cases }
  }
  private capture(): string | null { const n = this.name(); return n === '_' ? null : n }
  private patStar(): Pat { return this.eat('*') ? { t: 'pstar', id: this.capture() } : this.pat() }
  private pat(): Pat {
    const alts = [this.patOne()]
    while (this.eat('|')) alts.push(this.patOne())
    const p: Pat = alts.length > 1 ? { t: 'por', alts } : alts[0]
    return this.eat('as') ? { t: 'pas', p, id: this.name() } : p
  }
  private patOne(): Pat {
    const t = this.p
    if (this.eat('(') || this.eat('[')) {
      const end = t.v === '(' ? ')' : ']', items: Pat[] = []
      let comma = false
      while (!this.is(end)) { items.push(this.patStar()); if (!this.eat(',')) break; comma = true }
      this.need(end)
      return end === ')' && items.length === 1 && !comma && items[0].t !== 'pstar' ? items[0] : { t: 'pseq', items }
    }
    if (this.eat('{')) {
      const items: [Expr, Pat][] = []
      let rest: string | null = null
      while (!this.is('}')) { if (this.eat('**')) rest = this.name(); else { const k = this.primary(); this.need(':'); items.push([k, this.pat()]) } if (!this.eat(',')) break }
      this.need('}')
      return { t: 'pmap', items, rest }
    }
    if (t.k === 'num' || t.k === 'str' || this.is('-') || t.v === 'None' || t.v === 'True' || t.v === 'False') return { t: 'plit', e: this.arith() }
    const id = this.name()
    if (!this.is('.') && !this.is('(')) return { t: 'pcap', id: id === '_' ? null : id }
    let f: Expr = { t: 'name', id, line: t.line }
    while (this.eat('.')) f = { t: 'attr', o: f, n: this.name(), line: t.line }
    if (!this.eat('(')) return { t: 'plit', e: f }
    const args: Pat[] = [], kw: [string, Pat][] = []
    while (!this.is(')')) { if (this.p.k === 'name' && this.toks[this.i + 1].v === '=') { const n = this.name(); this.i++; kw.push([n, this.pat()]) } else args.push(this.pat()); if (!this.eat(',')) break }
    this.need(')')
    return { t: 'pcls', f, args, kw }
  }
  small(): Stmt {
    const line = this.p.line, w = this.p.k === 'name' ? this.p.v : ''
    const names = () => { const out = [this.name()]; while (this.eat(',')) out.push(this.name()); return out }
    switch (w) {
      case 'pass': case 'break': case 'continue': if (w !== 'pass' && !this.loops) this.fail(w === 'break' ? "'break' outside loop" : "'continue' not properly in loop"); this.i++; return { t: w, line }
      case 'return': if (this.gens.length < 2) this.fail("'return' outside function"); this.i++; return { t: 'return', line, e: this.p.k === 'nl' || this.is(';') ? null : this.exprList() }
      case 'raise': { this.i++; const e = this.p.k === 'nl' ? null : this.expr(); return { t: 'raise', line, e, from: this.eat('from') ? this.expr() : null } }
      case 'del': { this.i++; const targets = [this.unary()]; while (this.eat(',')) { if (this.p.k === 'nl') break; targets.push(this.unary()) } targets.forEach(t => { if (!['name', 'attr', 'index', 'tuple', 'list'].includes(t.t)) this.fail(`cannot delete ${t.t === 'call' ? 'function call' : t.t === 'num' || t.t === 'str' ? 'literal' : 'expression'}`) }); return { t: 'del', line, targets } }
      case 'assert': { this.i++; const c = this.expr(); return { t: 'assert', line, c, m: this.eat(',') ? this.expr() : null } }
      case 'global': case 'nonlocal': this.i++; return { t: w, line, names: names() }
      case 'import': {
        this.i++
        if (this.p.k === 'nl') this.fail("Expected one or more names after 'import'")
        const out: [string, string][] = []
        do { let n = this.name(); while (this.eat('.')) n += '.' + this.name(); out.push([n, this.eat('as') ? this.name() : n]) } while (this.eat(','))
        return { t: 'import', line, names: out }
      }
      case 'from': {
        this.i++
        let mod = this.name()
        const out: [string, string][] = []
        while (this.eat('.')) mod += '.' + this.name()
        this.need('import')
        if (this.p.k === 'nl') this.fail("Expected one or more names after 'import'")
        if (this.eat('*')) return { t: 'from', line, mod, names: [['*', '*']] }
        const par = this.eat('(')
        do { if (this.is(')')) break; const n = this.name(); out.push([n, this.eat('as') ? this.name() : n]) } while (this.eat(','))
        if (par) this.need(')')
        return { t: 'from', line, mod, names: out }
      }
    }
    const e = this.exprList()
    if (e.t === 'name' && (e.id === 'print' || e.id === 'exec') && (this.p.k === 'str' || this.p.k === 'num' || (this.p.k === 'name' && !KEYWORDS.has(this.p.v)))) this.fail(`Missing parentheses in call to '${e.id}'. Did you mean ${e.id}(...)?`)
    if (this.eat(':')) { this.expr(); return { t: 'ann', line, target: e, e: this.eat('=') ? this.exprList() : null } }
    if (this.p.k === 'op' && /^(\*\*|\/\/|>>|<<|[-+*/%&|^])=$/.test(this.p.v)) { const op = this.p.v.slice(0, -1); this.i++; this.check(e, false); return { t: 'aug', line, target: e, op, e: this.exprList() } }
    if (this.is('=')) {
      const targets = [e]
      let v = e
      while (this.eat('=')) { v = this.exprList(); targets.push(v) }
      targets.pop()
      targets.forEach(t => this.check(t, true))
      return { t: 'assign', line, targets, e: v }
    }
    return { t: 'expr', line, e }
  }
  check(e: Expr, many: boolean) {
    if (e.t === 'name' || e.t === 'attr' || e.t === 'index') return
    if (many && (e.t === 'tuple' || e.t === 'list')) { e.items.forEach(x => this.check(x.t === 'star' ? x.e : x, true)); return }
    const what = e.t === 'num' || e.t === 'str' || e.t === 'bytes' ? 'literal' : e.t === 'const' ? (e.v === null ? 'None' : e.v ? 'True' : 'False') : e.t === 'call' ? 'function call' : e.t === 'cmp' ? 'comparison' : e.t === 'fstr' ? 'f-string expression' : e.t === 'if' ? 'conditional expression' : e.t === 'lambda' ? 'lambda' : 'expression'
    this.fail(e.t === 'const' ? `cannot assign to ${what}` : `cannot assign to ${what} here. Maybe you meant '==' instead of '='?`)
  }
  private posOnly = 0
  params(end: string): Param[] {
    const out: Param[] = []
    let pos = 0
    let kind: 'pos' | 'kw' = 'pos'
    while (!this.is(end)) {
      if (this.eat('**')) out.push({ name: this.name(), def: null, kind: 'dstar' })
      else if (this.eat('*')) { if (!this.is(',')) out.push({ name: this.name(), def: null, kind: 'star' }); kind = 'kw' }
      else if (this.eat('/')) pos = out.length
      else {
        const name = this.name()
        if (end === ')' && this.eat(':')) this.expr()
        const def = this.eat('=') ? this.expr() : null
        if (!def && kind === 'pos' && out.some(p => p.kind === 'pos' && p.def)) this.fail('parameter without a default follows parameter with a default')
        if (out.some(p => p.name === name)) this.fail(`duplicate argument '${name}' in function definition`)
        out.push({ name, def, kind })
      }
      if (!this.eat(',')) break
    }
    this.posOnly = pos
    return out
  }
  targets(): Expr {
    const one = () => (this.eat('*') ? { t: 'star', e: this.unary() } as Expr : this.unary()), a = one()
    if (!this.is(',')) return a
    const items = [a]
    while (this.eat(',')) { if (this.is('in')) break; items.push(one()) }
    return { t: 'tuple', items }
  }
  exprList(): Expr {
    const one = (): Expr => (this.eat('*') ? { t: 'star', e: this.bitor() } : this.namedExpr())
    const a = one()
    if (!this.is(',')) return a
    const items = [a]
    while (this.eat(',')) { if (this.p.k === 'nl' || this.is('=') || this.is(')') || this.is(']') || this.is(':')) break; items.push(one()) }
    return { t: 'tuple', items }
  }
  namedExpr(): Expr {
    if (this.p.k === 'name' && this.toks[this.i + 1].v === ':=' && !KEYWORDS.has(this.p.v)) { const id = this.name(); this.i++; return { t: 'walrus', id, e: this.expr() } }
    return this.expr()
  }
  expr(): Expr {
    if (this.is('await')) this.fail('async and await are not available in this Python')
    if (this.is('yield')) {
      if (this.gens.length < 2) this.fail("'yield' outside function")
      this.i++; this.gens[this.gens.length - 1] = true
      if (this.eat('from')) return { t: 'yield', e: this.expr(), from: true }
      return { t: 'yield', e: this.p.k === 'nl' || this.is(')') ? null : this.exprList(), from: false }
    }
    if (this.eat('lambda')) { const params = this.params(':'); this.need(':'); return { t: 'lambda', params, body: this.expr() } }
    const a = this.or()
    if (this.is('if')) { this.i++; const c = this.or(); if (!this.eat('else')) this.fail("expected 'else' after 'if' expression"); return { t: 'if', c, a, b: this.expr() } }
    return a
  }
  or(): Expr { let a = this.and(); while (this.eat('or')) a = { t: 'bool', op: 'or', a, b: this.and() }; return a }
  and(): Expr { let a = this.not(); while (this.eat('and')) a = { t: 'bool', op: 'and', a, b: this.not() }; return a }
  not(): Expr { return this.eat('not') ? { t: 'un', op: 'not', e: this.not() } : this.comparison() }
  comparison(): Expr {
    const first = this.bitor(), rest: [string, Expr][] = []
    for (;;) {
      let op = ''
      if (this.p.k === 'op' && ['<', '>', '==', '>=', '<=', '!='].includes(this.p.v)) { op = this.p.v; this.i++ }
      else if (this.is('in')) { op = 'in'; this.i++ }
      else if (this.is('not') && this.toks[this.i + 1].v === 'in') { op = 'not in'; this.i += 2 }
      else if (this.eat('is')) op = this.eat('not') ? 'is not' : 'is'
      if (!op) return rest.length ? { t: 'cmp', first, rest } : first
      rest.push([op, this.bitor()])
    }
  }
  private left(ops: string[], next: () => Expr): Expr {
    let a = next()
    while (this.p.k === 'op' && ops.includes(this.p.v)) { const { v: op, line } = this.p; this.i++; a = { t: 'bin', op, a, b: next(), line } }
    return a
  }
  bitor = (): Expr => this.left(['|'], this.bitxor)
  bitxor = (): Expr => this.left(['^'], this.bitand)
  bitand = (): Expr => this.left(['&'], this.shift)
  shift = (): Expr => this.left(['<<', '>>'], this.arith)
  arith = (): Expr => this.left(['+', '-'], this.term)
  term = (): Expr => this.left(['*', '/', '//', '%', '@'], this.unary)
  unary = (): Expr => {
    if (this.p.k === 'op' && '-+~'.includes(this.p.v)) { const op = this.p.v; this.i++; return { t: 'un', op, e: this.unary() } }
    const a = this.primary(), line = this.p.line
    return this.eat('**') ? { t: 'bin', op: '**', a, b: this.unary(), line } : a
  }
  primary(): Expr {
    let a = this.atom()
    for (;;) {
      const line = this.p.line
      if (this.eat('.')) { const n = this.p; if (n.k !== 'name') this.fail(); this.i++; a = { t: 'attr', o: a, n: n.v, line } }
      else if (this.eat('(')) a = this.callRest(a, line)
      else if (this.eat('[')) {
        const items = [this.sub()], one = !this.is(',')
        while (this.eat(',')) { if (this.is(']')) break; items.push(this.sub()) }
        this.need(']')
        a = { t: 'index', o: a, i: one ? items[0] : { t: 'tuple', items }, line }
      } else return a
    }
  }
  sub(): Expr {
    const a = this.is(':') ? null : this.namedExpr()
    if (!this.eat(':')) return a!
    const b = this.is(':') || this.is(']') || this.is(',') ? null : this.expr()
    const c = this.eat(':') && !this.is(']') && !this.is(',') ? this.expr() : null
    return { t: 'slice', a, b, c }
  }
  callRest(f: Expr, line: number): Expr {
    const args: Expr[] = [], kw: [string | null, Expr][] = []
    while (!this.is(')')) {
      if (this.eat('**')) kw.push([null, this.expr()])
      else if (this.eat('*')) args.push({ t: 'star', e: this.expr() })
      else if (this.p.k === 'name' && this.toks[this.i + 1].v === '=' && this.toks[this.i + 1].k === 'op') { const n = this.name(); this.i++; kw.push([n, this.expr()]) }
      else {
        const e = this.namedExpr()
        if (this.is('for')) args.push({ t: 'comp', kind: 'gen', el: e, val: null, gens: this.gensOf() })
        else { if (kw.some(k => k[0])) this.fail('positional argument follows keyword argument'); args.push(e) }
      }
      if (!this.eat(',')) break
    }
    this.need(')')
    return { t: 'call', f, args, kw, line }
  }
  gensOf(): Comp[] {
    const out: Comp[] = []
    while (this.eat('for')) { const target = this.targets(); this.need('in'); const iter = this.or(), ifs: Expr[] = []; while (this.eat('if')) ifs.push(this.or()); out.push({ target, iter, ifs }) }
    return out
  }
  atom(): Expr {
    const t = this.p
    if (t.k === 'num') { this.i++; return t.e! }
    if (t.k === 'str') {
      this.i++
      if (this.p.k !== 'str') return t.e!
      const parts: FPart[] = [], add = (e: Expr) => { if (e.t === 'str') parts.push(e.v); else if (e.t === 'fstr') parts.push(...e.parts); else this.fail('cannot mix bytes and text') }
      add(t.e!)
      while (this.p.k === 'str') { add(this.p.e!); this.i++ }
      return parts.every(x => typeof x === 'string') ? { t: 'str', v: parts.join('') } : { t: 'fstr', parts }
    }
    if (t.k === 'name') {
      if (t.v === 'None') { this.i++; return { t: 'const', v: null } }
      if (t.v === 'True' || t.v === 'False') { this.i++; return { t: 'const', v: t.v === 'True' } }
      if (KEYWORDS.has(t.v)) this.fail(['else', 'elif', 'except', 'finally'].includes(t.v) ? `'${t.v}' has no matching block above it. Check the indentation` : `'${t.v}' cannot be used here`)
      this.i++
      return { t: 'name', id: t.v, line: t.line }
    }
    if (this.eat('...')) return { t: 'const', v: null }
    if (this.eat('(')) {
      if (this.eat(')')) return { t: 'tuple', items: [] }
      if (this.is('yield')) { const e = this.expr(); this.need(')'); return e }
      const star = this.is('*'), e = star ? this.exprList() : this.namedExpr()
      if (this.is('for')) { const gens = this.gensOf(); this.need(')'); return { t: 'comp', kind: 'gen', el: e, val: null, gens } }
      if (star || !this.is(',')) { this.need(')'); return e }
      const items = [e]
      while (this.eat(',')) { if (this.is(')')) break; items.push(this.eat('*') ? { t: 'star', e: this.bitor() } : this.namedExpr()) }
      this.need(')')
      return { t: 'tuple', items }
    }
    if (this.eat('[')) {
      const items = this.items(']')
      if (items.length === 1 && this.is('for')) { const gens = this.gensOf(); this.need(']'); return { t: 'comp', kind: 'list', el: items[0], val: null, gens } }
      this.need(']')
      return { t: 'list', items }
    }
    if (this.eat('{')) {
      if (this.eat('}')) return { t: 'dict', items: [] }
      if (this.is('**')) return this.dictRest([])
      const k = this.eat('*') ? { t: 'star', e: this.bitor() } as Expr : this.namedExpr()
      if (this.eat(':')) {
        const v = this.expr()
        if (this.is('for')) { const gens = this.gensOf(); this.need('}'); return { t: 'comp', kind: 'dict', el: k, val: v, gens } }
        return this.dictRest([[k, v]])
      }
      if (this.is('for')) { const gens = this.gensOf(); this.need('}'); return { t: 'comp', kind: 'set', el: k, val: null, gens } }
      const items = [k]
      while (this.eat(',')) { if (this.is('}')) break; items.push(this.eat('*') ? { t: 'star', e: this.bitor() } : this.namedExpr()) }
      this.need('}')
      return { t: 'set', items }
    }
    return this.fail(t.k === 'end' || t.k === 'nl' ? 'the line ends too early' : 'invalid syntax')
  }
  items(end: string): Expr[] {
    const out: Expr[] = []
    while (!this.is(end)) { out.push(this.eat('*') ? { t: 'star', e: this.bitor() } : this.namedExpr()); if (!this.eat(',')) break }
    return out
  }
  dictRest(items: [Expr | null, Expr][]): Expr {
    if (items.length && !this.eat(',')) { this.need('}'); return { t: 'dict', items } }
    while (!this.is('}')) {
      if (this.eat('**')) items.push([null, this.bitor()])
      else { const k = this.expr(); if (!this.eat(':')) this.fail("':' expected after dictionary key"); items.push([k, this.expr()]) }
      if (!this.eat(',')) break
    }
    this.need('}')
    return { t: 'dict', items }
  }
}

export function parse(src: string): { body: Stmt[]; comments: Map<number, string> } {
  const comments = new Map<number, string>()
  return { body: new Parser(tokenize(src.replace(/\r\n?/g, '\n'), comments)).file(), comments }
}
export function parseExpr(src: string, line = 1): Expr {
  const p = new Parser(tokenize(src, null, line)), e = p.exprList()
  if (p.p.k === 'nl') p.i++
  if (p.p.k !== 'end') p.fail()
  return e
}
