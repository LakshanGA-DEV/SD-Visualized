// Says in plain words what a line of Python does. Works for any code, because it reads the syntax tree.
import { parse, type Expr, type FPart, type Param, type Pat, type Stmt } from '../py/parse'

// ---------------------------------------------------------------- back to source text
const RANK: Record<string, number> = { '**': 9, '*': 7, '/': 7, '//': 7, '%': 7, '@': 7, '+': 6, '-': 6, '<<': 5, '>>': 5, '&': 4, '^': 3, '|': 2 }
const q = (s: string) => JSON.stringify(s).replace(/\\u([0-9a-f]{4})/g, '\\u$1')
const wrapIf = (on: boolean, s: string) => (on ? `(${s})` : s)
const low = (e: Expr) => ['bool', 'cmp', 'if', 'lambda', 'walrus', 'yield'].includes(e.t) || (e.t === 'un' && e.op === 'not')
const parts = (ps: FPart[]): string => ps.map(p => (typeof p === 'string' ? p.replace(/[{}]/g, '$&$&').replace(/\n/g, '\\n') : `{${p.src}${p.conv ? `!${p.conv}` : ''}${p.spec ? `:${parts(p.spec)}` : ''}}`)).join('')
const params = (ps: Param[]) => ps.map((p, i) => (p.kind === 'star' ? '*' : p.kind === 'dstar' ? '**' : p.kind === 'kw' && !ps.slice(0, i).some(x => x.kind === 'star' || x.kind === 'kw') ? '*, ' : '') + p.name + (p.def ? `=${text(p.def)}` : '')).join(', ')
/** An expression written as Python again. */
export function text(e: Expr): string {
  const list = (xs: Expr[]) => xs.map(text).join(', ')
  switch (e.t) {
    case 'num': return e.float && Number.isInteger(e.v) ? `${e.v}.0` : String(e.v)
    case 'str': return q(e.v)
    case 'bytes': return `b${q(String.fromCharCode(...e.v))}`
    case 'fstr': return `f"${parts(e.parts).replace(/"/g, "'")}"`
    case 'const': return e.v === null ? 'None' : e.v ? 'True' : 'False'
    case 'name': return e.id
    case 'list': return `[${list(e.items)}]`
    case 'tuple': return `(${list(e.items)}${e.items.length === 1 ? ',' : ''})`
    case 'set': return `{${list(e.items)}}`
    case 'dict': return `{${e.items.map(([k, v]) => (k ? `${text(k)}: ${text(v)}` : `**${text(v)}`)).join(', ')}}`
    case 'comp': { const [a, b] = e.kind === 'list' ? '[]' : e.kind === 'gen' ? '()' : '{}'; return `${a}${text(e.el)}${e.val ? `: ${text(e.val)}` : ''}${e.gens.map(g => ` for ${bare(g.target)} in ${text(g.iter)}${g.ifs.map(c => ` if ${text(c)}`).join('')}`).join('')}${b}` }
    case 'attr': return `${wrapIf(low(e.o) || e.o.t === 'bin', text(e.o))}.${e.n}`
    case 'index': return `${wrapIf(low(e.o) || e.o.t === 'bin', text(e.o))}[${bare(e.i)}]`
    case 'slice': return `${e.a ? text(e.a) : ''}:${e.b ? text(e.b) : ''}${e.c ? `:${text(e.c)}` : ''}`
    case 'call': return `${wrapIf(low(e.f), text(e.f))}(${[...e.args.map(a => (a.t === 'comp' && a.kind === 'gen' && e.args.length === 1 ? text(a).slice(1, -1) : text(a))), ...e.kw.map(([n, v]) => (n ? `${n}=${text(v)}` : `**${text(v)}`))].join(', ')})`
    case 'star': return `*${text(e.e)}`
    case 'un': return e.op === 'not' ? `not ${wrapIf(e.e.t === 'bool' || e.e.t === 'if', text(e.e))}` : `${e.op}${wrapIf(low(e.e) || (e.e.t === 'bin' && e.e.op !== '**'), text(e.e))}`
    case 'bin': { const r = RANK[e.op], sub = (x: Expr, right: boolean) => wrapIf(low(x) || (x.t === 'un' && e.op === '**' && !right) || (x.t === 'bin' && (RANK[x.op] < r || (RANK[x.op] === r && right !== (e.op === '**')))), text(x)); return `${sub(e.a, false)} ${e.op} ${sub(e.b, true)}` }
    case 'cmp': return [e.first, ...e.rest.map(r => r[1])].map(x => wrapIf(low(x), text(x))).reduce((s, x, i) => `${s} ${e.rest[i - 1][0]} ${x}`)
    case 'bool': return `${wrapIf(e.a.t === 'if' || (e.op === 'and' && e.a.t === 'bool' && e.a.op === 'or'), text(e.a))} ${e.op} ${wrapIf(e.b.t === 'if' || (e.op === 'and' && e.b.t === 'bool' && e.b.op === 'or'), text(e.b))}`
    case 'if': return `${text(e.a)} if ${text(e.c)} else ${text(e.b)}`
    case 'lambda': return `lambda${e.params.length ? ` ${params(e.params)}` : ''}: ${text(e.body)}`
    case 'walrus': return `(${e.id} := ${text(e.e)})`
    case 'yield': return `yield${e.from ? ' from' : ''}${e.e ? ` ${text(e.e)}` : ''}`
  }
}
const bare = (e: Expr) => (e.t === 'tuple' && e.items.length > 1 ? e.items.map(text).join(', ') : text(e))
const code = (e: Expr | string) => { const s = typeof e === 'string' ? e : bare(e); return `\`${s.length > 64 ? `${s.slice(0, 62)}…` : s}\`` }
const and = (xs: string[], word = 'and') => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs[xs.length - 1]}`)

// ---------------------------------------------------------------- values
const n1 = (e: Expr) => (e.t === 'num' && !e.float ? String(Number(e.v) - 1) : null)
const upTo = (e: Expr) => n1(e) ?? `${text(e)} − 1`
function range(a: Expr[]): string {
  if (a.length === 1) return `the numbers from 0 to ${upTo(a[0])}`
  if (a.length === 2) return `the numbers from ${text(a[0])} to ${upTo(a[1])}`
  const back = a[2].t === 'un' && a[2].op === '-', step = back ? text((a[2] as Extract<Expr, { t: 'un' }>).e) : text(a[2])
  return `the numbers from ${text(a[0])} ${back ? 'down ' : ''}to just before ${text(a[1])}${step === '1' ? '' : `, in steps of ${step}`}`
}
type Say = (a: Expr[], kw: Map<string, Expr>) => string
const CALLS: Record<string, Say> = {
  len: ([x]) => `the number of items in ${val(x)}`, range: a => range(a), sum: ([x]) => `the sum of ${val(x)}`, abs: ([x]) => `${val(x)} without its minus sign`, round: ([x, d]) => `${val(x)} rounded${d ? ` to ${val(d)} decimal places` : ' to a whole number'}`,
  min: a => `the smallest ${a.length > 1 ? `of ${and(a.map(val))}` : `item of ${val(a[0])}`}`, max: a => `the largest ${a.length > 1 ? `of ${and(a.map(val))}` : `item of ${val(a[0])}`}`,
  sorted: ([x], kw) => `a new list with the items of ${val(x)}, sorted${kw.has('key') ? ` by ${code(kw.get('key')!)}` : ''}${kw.has('reverse') ? ' from large to small' : ''}`,
  int: ([x]) => (x ? `${val(x)} as a whole number` : 'the number 0'), float: ([x]) => (x ? `${val(x)} as a decimal number` : 'the number 0.0'), str: ([x]) => (x ? `${val(x)} as text` : 'an empty text'), bool: ([x]) => `True or False, depending on ${val(x)}`,
  list: ([x]) => (x ? `a new list with the items of ${val(x)}` : 'an empty list'), set: ([x]) => (x ? `a set with the different items of ${val(x)}` : 'an empty set'), dict: ([x]) => (x ? `a dictionary made from ${val(x)}` : 'an empty dictionary'), tuple: ([x]) => (x ? `a tuple with the items of ${val(x)}` : 'an empty tuple'),
  input: ([x]) => `what the user types${x ? ` after the question ${val(x)}` : ''}`, enumerate: ([x]) => `the items of ${val(x)} together with their position`, zip: a => `pairs that take one item from each of ${and(a.map(val))}`, reversed: ([x]) => `the items of ${val(x)} from back to front`,
  isinstance: ([x, t]) => `whether ${val(x)} is of the type ${code(t)}`, type: ([x]) => `the type of ${val(x)}`, deque: ([x]) => (x ? `a queue with the items of ${val(x)}` : 'an empty queue'), Counter: ([x]) => (x ? `how often each item occurs in ${val(x)}` : 'an empty counter'), defaultdict: () => 'a dictionary that fills in missing keys by itself',
  heappop: ([h]) => `the smallest item, taken out of the heap ${val(h)}`, ord: ([x]) => `the code number of the character ${val(x)}`, chr: ([x]) => `the character with the code number ${val(x)}`, any: ([x]) => `True if at least one of ${val(x)} is true`, all: ([x]) => `True if all of ${val(x)} are true`, open: ([f]) => `the file ${val(f)}, opened`,
}
/** Methods as a value: "text.upper()" is … */
const METHODS: Record<string, (o: string, a: Expr[]) => string> = {
  upper: o => `${o} in capital letters`, lower: o => `${o} in small letters`, strip: o => `${o} without the spaces at both ends`, title: o => `${o} with a capital letter for each word`, split: (o, a) => `the parts of ${o}, cut at ${a[0] ? val(a[0]) : 'spaces'}`, join: (o, a) => `one text made of ${val(a[0])}, with ${o} in between`, replace: (o, a) => `${o} with ${val(a[0])} replaced by ${val(a[1])}`,
  startswith: (o, a) => `whether ${o} begins with ${val(a[0])}`, endswith: (o, a) => `whether ${o} ends with ${val(a[0])}`, isdigit: o => `whether ${o} has only digits`, isalpha: o => `whether ${o} has only letters`, count: (o, a) => `how often ${val(a[0])} occurs in ${o}`, index: (o, a) => `the position of ${val(a[0])} in ${o}`, find: (o, a) => `the position of ${val(a[0])} in ${o}, or −1`,
  get: (o, a) => `the value for ${val(a[0])} in ${o}${a[1] ? `, or ${val(a[1])} if it is missing` : ', or None if it is missing'}`, items: o => `the keys and values of ${o}`, keys: o => `the keys of ${o}`, values: o => `the values of ${o}`, copy: o => `a copy of ${o}`,
  pop: (o, a) => (a[0] ? `item ${val(a[0])}, taken out of ${o}` : `the last item, taken out of ${o}`), popleft: o => `the first item, taken out of ${o}`,
}
const args = (e: Extract<Expr, { t: 'call' }>) => new Map(e.kw.filter((k): k is [string, Expr] => k[0] !== null))
/** A value as a part of a sentence. */
function val(e: Expr): string {
  switch (e.t) {
    case 'str': return e.v === '' ? 'an empty text' : code(e)
    case 'fstr': return `the text ${code(e)} with the values filled in`
    case 'list': return e.items.length ? (e.items.length > 4 ? `a list with ${e.items.length} items` : `the list ${code(e)}`) : 'an empty list'
    case 'dict': return e.items.length ? `a dictionary with ${e.items.length} ${e.items.length === 1 ? 'entry' : 'entries'}` : 'an empty dictionary'
    case 'tuple': return e.items.length ? code(e) : 'an empty tuple'
    case 'set': return `the set ${code(e)}`
    case 'index': return e.i.t === 'slice' ? slice(e.o, e.i) : e.i.t === 'un' && e.i.op === '-' && e.i.e.t === 'num' && e.i.e.v === 1 ? `the last item of ${val(e.o)}` : `item ${code(e.i)} of ${val(e.o)}`
    case 'call': {
      if (e.f.t === 'name' && Object.hasOwn(CALLS, e.f.id) && (e.args.length || /^(int|float|str|list|set|dict|tuple|input|deque|Counter|defaultdict)$/.test(e.f.id))) return CALLS[e.f.id](e.args, args(e))
      if (e.f.t === 'attr' && Object.hasOwn(METHODS, e.f.n) && (e.args.length || !/^(join|replace|startswith|endswith|count|index|find|get)$/.test(e.f.n))) return METHODS[e.f.n](val(e.f.o), e.args)
      if (e.f.t === 'attr' && e.f.n === 'heappop') return CALLS.heappop(e.args, args(e))
      if (e.f.t === 'name' && /^[A-Z]/.test(e.f.id)) return `a new ${code(e.f.id)} object${e.args.length ? ` made with ${and(e.args.map(a => code(a)))}` : ''}`
      return `the answer of ${code(e)}`
    }
    case 'comp': { const g = e.gens[0], what = e.kind === 'dict' ? `${code(e.el)}: ${code(e.val!)}` : code(e.el); return `${e.kind === 'list' ? 'a list' : e.kind === 'set' ? 'a set' : e.kind === 'dict' ? 'a dictionary' : 'a series'} of ${what} for each ${and(e.gens.map(x => `${code(x.target)} in ${val(x.iter)}`), 'and each')}${g.ifs.length ? `, but only if ${and(g.ifs.map(cond))}` : ''}` }
    case 'bin': { const op = e.op === '//' ? ' (division without the rest)' : e.op === '%' && e.a.t !== 'str' ? ' (the rest of a division)' : e.op === '**' ? ' (to the power of)' : ''; return `the result of ${code(e)}${op}` }
    case 'if': return `${val(e.a)} if ${cond(e.c)}, otherwise ${val(e.b)}`
    case 'cmp': case 'bool': return `the answer to "${cond(e)}?"`
    case 'un': return e.op === 'not' ? `the opposite of ${val(e.e)}` : code(e)
    case 'lambda': return `a small function that turns ${and(e.params.map(p => code(p.name))) || 'nothing'} into ${code(e.body)}`
    default: return code(e)
  }
}
function slice(o: Expr, s: Extract<Expr, { t: 'slice' }>): string {
  const w = val(o)
  if (!s.a && !s.b) return s.c ? (text(s.c) === '-1' ? `${w} from back to front` : `every item of ${w} in steps of ${text(s.c)}`) : `a copy of ${w}`
  return `the part of ${w} ${s.a ? `from position ${text(s.a)}` : 'from the start'}${s.b ? ` up to, but without, position ${text(s.b)}` : ' to the end'}`
}
const CMP: Record<string, string> = { '==': 'equals', '!=': 'is not equal to', '<': 'is smaller than', '>': 'is larger than', '<=': 'is at most', '>=': 'is at least', in: 'is in', 'not in': 'is not in', is: 'is', 'is not': 'is not' }
/** A condition as a sentence: "x is larger than 3". */
function cond(e: Expr): string {
  if (e.t === 'cmp') return e.rest.length === 1 ? `${val(e.first)} ${CMP[e.rest[0][0]]} ${val(e.rest[0][1])}` : `${code(e)} holds`
  if (e.t === 'bool') return `${cond(e.a)} ${e.op} ${cond(e.b)}`
  if (e.t === 'un' && e.op === 'not') return e.e.t === 'name' || e.e.t === 'attr' ? `${code(e.e)} is empty, zero or False` : `it is not true that ${cond(e.e)}`
  if (e.t === 'const') return e.v ? 'always' : 'never'
  if (e.t === 'name' || e.t === 'attr' || e.t === 'index') return `${val(e)} is true or not empty`
  if (e.t === 'call' && e.f.t === 'attr' && /^(startswith|endswith|isdigit|isalpha)$/.test(e.f.n)) return val(e).replace(/^whether /, '')
  return `${code(e)} is true`
}

// ---------------------------------------------------------------- statements
const DO: Record<string, (o: string, a: Expr[]) => string> = {
  append: (o, a) => `Add ${val(a[0])} at the end of ${o}.`, add: (o, a) => `Add ${val(a[0])} to ${o}.`, extend: (o, a) => `Add all items of ${val(a[0])} at the end of ${o}.`, insert: (o, a) => `Put ${val(a[1])} into ${o} at position ${val(a[0])}.`, remove: (o, a) => `Remove ${val(a[0])} from ${o}.`, discard: (o, a) => `Remove ${val(a[0])} from ${o}, if it is there.`,
  pop: (o, a) => (a[0] ? `Take item ${val(a[0])} out of ${o}.` : `Take the last item out of ${o}.`), popleft: o => `Take the first item out of ${o}.`, appendleft: (o, a) => `Add ${val(a[0])} at the front of ${o}.`, sort: o => `Sort ${o} in place.`, reverse: o => `Turn ${o} around, in place.`, clear: o => `Empty ${o}.`, update: (o, a) => `Put everything from ${a[0] ? val(a[0]) : 'the given values'} into ${o}.`,
  write: (o, a) => `Write ${val(a[0])} into ${o}.`, close: o => `Close ${o}.`, move_to_end: (o, a) => `Move ${val(a[0])} to the end of ${o}.`,
}
const AUG: Record<string, (t: string, v: string) => string> = { '+': (t, v) => `Add ${v} to ${t}.`, '-': (t, v) => `Subtract ${v} from ${t}.`, '*': (t, v) => `Multiply ${t} by ${v}.`, '/': (t, v) => `Divide ${t} by ${v}.`, '//': (t, v) => `Divide ${t} by ${v} and drop the rest.`, '%': (t, v) => `Keep only the rest of ${t} divided by ${v}.` }
function target(t: Expr, v: Expr): string {
  if (t.t === 'index') return `Put ${val(v)} into ${val(t.o)} at ${t.i.t === 'slice' ? 'the positions' : t.o.t === 'name' ? 'position or key' : 'position'} ${code(t.i)}.`
  if (t.t === 'attr') return `Remember ${val(v)} as ${code(t)}, a value that belongs to ${code(t.o)}.`
  if (t.t === 'tuple' || t.t === 'list') {
    const names = t.items.map(x => code(x))
    if (v.t === 'tuple' && v.items.length === t.items.length) { const a = t.items.map(text), b = v.items.map(text); if (a.length === 2 && a[0] === b[1] && a[1] === b[0]) return `Swap ${names[0]} and ${names[1]}.`; return `At the same moment: ${v.items.map((x, i) => `${names[i]} becomes ${val(x)}`).join(', ')}.` }
    return `Unpack ${val(v)} into ${and(names)}.`
  }
  return `Store ${val(v)} under the name ${code(t)}.`
}
const pattern = (p: Pat): string => { switch (p.t) { case 'plit': return text(p.e); case 'pcap': return p.id ?? '_'; case 'pstar': return `*${p.id ?? '_'}`; case 'pseq': return `[${p.items.map(pattern).join(', ')}]`; case 'pmap': return `{${p.items.map(([k, v]) => `${text(k)}: ${pattern(v)}`).join(', ')}}`; case 'pcls': return `${text(p.f)}(${[...p.args.map(pattern), ...p.kw.map(([n, v]) => `${n}=${pattern(v)}`)].join(', ')})`; case 'por': return p.alts.map(pattern).join(' | '); case 'pas': return `${pattern(p.p)} as ${p.id}` } }
function call(e: Extract<Expr, { t: 'call' }>): string {
  if (e.f.t === 'name' && e.f.id === 'print') return e.args.length ? `Show ${and(e.args.map(val))} on the screen.` : 'Show an empty line.'
  if (e.f.t === 'name' && e.f.id === 'super') return 'Use the parent class.'
  if (e.f.t === 'attr' && e.f.o.t === 'call' && e.f.o.f.t === 'name' && e.f.o.f.id === 'super') return `Run ${code(e.f.n)} of the parent class too.`
  const fn = e.f.t === 'attr' ? e.f.n : e.f.t === 'name' ? e.f.id : ''
  if (fn === 'heappush' && e.args[1]) return `Put ${val(e.args[1])} into the heap ${val(e.args[0])}.`
  if (fn === 'heappop') return `Take the smallest item out of the heap ${val(e.args[0])}.`
  if (fn === 'heapify') return `Arrange ${val(e.args[0])} as a heap, so the smallest item comes first.`
  if (e.f.t === 'attr' && Object.hasOwn(DO, fn) && (e.args.length || /^(pop|popleft|sort|reverse|clear|update|close)$/.test(fn))) return DO[fn](val(e.f.o), e.args)
  return `Run ${code(e.f)}${e.args.length ? ` with ${and(e.args.map(a => code(a)))}` : ''}.`
}
function line(s: Stmt, word = 'If'): string {
  switch (s.t) {
    case 'expr': return s.e.t === 'call' ? call(s.e) : s.e.t === 'str' ? 'A text that explains the code. Python does nothing with it.' : s.e.t === 'yield' ? give(s.e) : `Work out ${code(s.e)}.`
    case 'assign': return s.e.t === 'yield' ? `${give(s.e)} When it goes on, store what was sent in under ${and(s.targets.map(t => code(t)))}.` : s.targets.length > 1 ? `Store ${val(s.e)} under ${and(s.targets.map(t => code(t)))}.` : target(s.targets[0], s.e)
    case 'ann': return s.e ? target(s.target, s.e) : `Say which type ${code(s.target)} should have.`
    case 'aug': return AUG[s.op]?.(val(s.target), val(s.e)) ?? `Combine ${val(s.target)} with ${val(s.e)} using ${code(s.op)} and keep the result.`
    case 'if': return `${word} ${cond(s.c)}, run the indented lines below${s.b.length ? '. Otherwise skip to the next part' : '. If not, skip them'}.`
    case 'while': return s.c.t === 'const' && s.c.v ? 'Repeat the indented lines again and again, until a break or return.' : `Repeat the indented lines as long as ${cond(s.c)}.`
    case 'for': return s.iter.t === 'call' && s.iter.f.t === 'name' && s.iter.f.id === 'range' ? `Repeat the indented lines. ${code(s.target)} goes through ${range(s.iter.args)}.` : `Go through ${val(s.iter)}, one after the other. The current one is called ${code(s.target)}.`
    case 'def': return `Teach Python the function ${code(s.name)}${s.params.length ? `, which needs ${and(s.params.map(p => code(p.name)))}` : ''}. Its lines run only when it is called.`
    case 'class': return `Describe a new kind of object called ${code(s.name)}${s.bases.length ? `, based on ${and(s.bases.map(b => code(b)))}` : ''}.`
    case 'return': return s.e ? `Leave the function and hand back ${val(s.e)}.` : 'Leave the function.'
    case 'raise': return s.e ? `Stop here with the error ${code(s.e)}.` : 'Pass the same error on.'
    case 'assert': return `Check that ${cond(s.c)}. If not, stop with an error.`
    case 'del': return `Delete ${and(s.targets.map(t => code(t)))}.`
    case 'try': return 'Try the indented lines. If one of them fails, jump to the matching except.'
    case 'with': return `Use ${and(s.items.map(i => `${val(i.e)}${i.as ? ` as ${code(i.as)}` : ''}`))} for the indented lines, then clean up by itself.`
    case 'match': return `Compare ${val(s.e)} with the cases below, from top to bottom.`
    case 'import': return `Load ${and(s.names.map(([m]) => code(m)))}, so that its tools can be used.`
    case 'from': return `Take ${s.names[0][0] === '*' ? 'everything' : and(s.names.map(([n]) => code(n)))} from the module ${code(s.mod)}.`
    case 'global': return `Use ${and(s.names.map(n => code(n)))} of the whole program, not a local copy.`
    case 'nonlocal': return `Use ${and(s.names.map(n => code(n)))} of the outer function, not a local copy.`
    case 'pass': return 'Do nothing.'
    case 'break': return 'Leave the loop now.'
    case 'continue': return 'Skip the rest of this round and start the next one.'
  }
}
const give = (e: Extract<Expr, { t: 'yield' }>) => (e.from ? `Hand out everything from ${val(e.e!)}, one by one.` : `Hand out ${e.e ? val(e.e) : 'None'} and pause here until the next one is wanted.`)

/** Line number → sentence. Empty when the code has a mistake. */
export function explain(src: string): Map<number, string> {
  const out = new Map<number, string>()
  const put = (n: number, s: string) => { if (!out.has(n)) out.set(n, s) }
  const walk = (b: Stmt[], word?: string) => b.forEach(s => {
    put(s.line, line(s, word))
    if (s.t === 'if') { walk(s.a); if (s.b.length === 1 && s.b[0].t === 'if') walk(s.b, 'Otherwise, if'); else walk(s.b) }
    else if (s.t === 'while' || s.t === 'for') { walk(s.a); walk(s.b) }
    else if (s.t === 'def' || s.t === 'class' || s.t === 'with') walk(s.body)
    else if (s.t === 'try') { walk(s.body); s.handlers.forEach(h => { put(h.line, h.type ? `If the error is ${code(h.type)}, go on here${h.name ? `. The error is called ${code(h.name)}` : ''}.` : 'If any error happened, go on here.'); walk(h.body) }); walk(s.orelse); walk(s.final) }
    else if (s.t === 'match') s.cases.forEach(c => { put(c.line, c.pat.t === 'pcap' && c.pat.id === null ? 'If no case fitted so far, run these lines.' : `Does it look like ${code(pattern(c.pat))}${c.guard ? `, and is it true that ${cond(c.guard)}` : ''}? Then run these lines.`); walk(c.body) })
  })
  try { walk(parse(src).body) } catch { out.clear() }
  return out
}
