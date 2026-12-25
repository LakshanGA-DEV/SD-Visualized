// The arithmetic of a capacity estimate (SD005), as plain functions.
export interface Load { users: number; actions: number; peak: number; seconds: number; perServer: number; reserve: number; kb: number; copies: number; days: number; tokens: number; price: number }
export const FIELDS: { key: keyof Load; label: string; min: number; max: number; step: number; unit: string; group: string }[] = [
  { key: 'users', label: 'Users per day', min: 100, max: 1_000_000, step: 100, unit: '', group: 'Traffic' }, { key: 'actions', label: 'Requests per user and day', min: 1, max: 200, step: 1, unit: '', group: 'Traffic' }, { key: 'peak', label: 'Peak compared with the average', min: 1, max: 20, step: 0.5, unit: '×', group: 'Traffic' },
  { key: 'seconds', label: 'Time to serve one request', min: 0.01, max: 30, step: 0.01, unit: 's', group: 'Servers' }, { key: 'perServer', label: 'Requests one server handles at once', min: 1, max: 1000, step: 1, unit: '', group: 'Servers' }, { key: 'reserve', label: 'Reserve', min: 0, max: 200, step: 5, unit: '%', group: 'Servers' },
  { key: 'kb', label: 'Data stored per request', min: 0, max: 10_000, step: 0.5, unit: 'KB', group: 'Storage' }, { key: 'copies', label: 'Copies kept', min: 1, max: 6, step: 1, unit: '', group: 'Storage' }, { key: 'days', label: 'Days kept', min: 1, max: 3650, step: 1, unit: '', group: 'Storage' },
  { key: 'tokens', label: 'Model tokens per request', min: 0, max: 100_000, step: 100, unit: '', group: 'Model cost' }, { key: 'price', label: 'Your price for a million tokens', min: 0, max: 100, step: 0.05, unit: '', group: 'Model cost' },
]
export const PRESETS: { name: string; load: Load }[] = [
  { name: 'AI study assistant', load: { users: 10_000, actions: 8, peak: 4, seconds: 2, perServer: 8, reserve: 30, kb: 2, copies: 3, days: 365, tokens: 1500, price: 1 } },
  { name: 'Course website', load: { users: 50_000, actions: 30, peak: 5, seconds: 0.05, perServer: 50, reserve: 30, kb: 0.5, copies: 2, days: 90, tokens: 0, price: 0 } },
  { name: 'Photo sharing', load: { users: 200_000, actions: 3, peak: 4, seconds: 0.3, perServer: 100, reserve: 30, kb: 2000, copies: 3, days: 365, tokens: 0, price: 0 } },
  { name: 'Prediction API', load: { users: 2000, actions: 200, peak: 8, seconds: 0.08, perServer: 16, reserve: 50, kb: 1, copies: 2, days: 180, tokens: 0, price: 0 } },
]
export interface Estimate { perDay: number; average: number; peak: number; atOnce: number; servers: number; load: number; gbDay: number; gbTotal: number; tokensDay: number; costMonth: number }
export function estimate(l: Load): Estimate {
  const perDay = l.users * l.actions, average = perDay / 86_400, peak = average * l.peak, atOnce = peak * l.seconds
  const servers = Math.max(1, Math.ceil(+((atOnce * (1 + l.reserve / 100)) / l.perServer).toFixed(9))), gbDay = (perDay * l.kb * l.copies) / 1e6
  return { perDay, average, peak, atOnce, servers, load: atOnce / (servers * l.perServer), gbDay, gbTotal: gbDay * l.days, tokensDay: perDay * l.tokens, costMonth: (perDay * l.tokens * 30 * l.price) / 1e6 }
}
/** A number people can read: 12,300 or 1.2 million. */
export function big(n: number): string {
  if (n >= 1e12) return `${+(n / 1e12).toPrecision(3)} trillion`
  if (n >= 1e9) return `${+(n / 1e9).toPrecision(3)} billion`
  if (n >= 1e6) return `${+(n / 1e6).toPrecision(3)} million`
  return n >= 100 ? Math.round(n).toLocaleString('en-US') : String(+n.toPrecision(3))
}
export const size = (gb: number) => (gb >= 1e6 ? `${+(gb / 1e6).toPrecision(3)} PB` : gb >= 1000 ? `${+(gb / 1000).toPrecision(3)} TB` : gb >= 1 ? `${+gb.toPrecision(3)} GB` : `${+(gb * 1000).toPrecision(3)} MB`)
/** Which part of the design deserves attention first. */
export function advice(l: Load, e: Estimate): string[] {
  const a: string[] = []
  a.push(e.servers === 1 ? 'One server is enough for the peak. Run a second one only so that a failure does not stop everything (SD008).' : `Plan ${e.servers} servers behind a load balancer (SD045). They must be stateless (SD047).`)
  if (l.seconds >= 1) a.push('Each request takes a second or more. Put long work into a queue (SD061) or stream the answer (SD026).')
  if (e.peak >= 100) a.push('At this rate a cache in front of the database pays off (SD041).')
  if (l.kb >= 500) a.push('Large items belong into object storage, not into the database (SD037).')
  if (e.gbTotal >= 2000) a.push('The storage outgrows one ordinary disk. Think about how long you must keep it, then about sharding (SD053).')
  if (l.tokens > 0) a.push('Model tokens are a running cost. Set a budget per user and cache equal questions (SD086).')
  return a
}
