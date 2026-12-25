// Small line icons for the boxes of a system picture, chosen by the name of the box.
const D = {
  user: 'M10 9a3.300 3.300 0 1 0 0-6.600A3.300 3.300 0 0 0 10 9zM3.500 17.500c.5-4 3-6 6.500-6s6 2 6.500 6',
  db: 'M3.500 5c0-3.300 13-3.300 13 0s-13 3.300-13 0zM3.500 5v10c0 3.300 13 3.300 13 0V5M3.500 10c0 3.300 13 3.300 13 0',
  cache: 'M11 2 4 11h5l-1 7 8-10h-5.500z',
  queue: 'M2.500 5h15v10h-15zM7 5v10M12 5v10',
  gate: 'M10 2.500 16.500 5v5c0 4-3 6.500-6.500 7.500C6.500 16.500 3.500 14 3.500 10V5z',
  split: 'M3 10h5M8 10l6-5.500M8 10l6 5.500M8 10h7M14 4.500h2.500M14 15.500h2.500M15 10h2',
  ai: 'M10 2.500v3M10 14.500v3M2.500 10h3M14.500 10h3M6 6h8v8H6zM4.500 4.500 6 6M15.500 4.500 14 6M4.500 15.500 6 14M15.500 15.500 14 14',
  file: 'M5 2.500h7l3.500 3.500v11.500H5zM12 2.500V6h3.500M7.500 10h5M7.500 13h5',
  net: 'M10 2.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM2.500 10h15M10 2.500c-5 5-5 10 0 15M10 2.500c5 5 5 10 0 15',
  gear: 'M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 2.500v2M10 15.500v2M2.500 10h2M15.500 10h2M4.700 4.700l1.400 1.400M13.900 13.900l1.400 1.400M4.700 15.300l1.400-1.400M13.900 6.100l1.400-1.400',
  chart: 'M3 17V3M3 17h14M6.500 14v-4M10 14V6M13.500 14V9',
  server: 'M3 3.500h14v5.500H3zM3 11h14v5.500H3zM6 6.200h.1M6 13.700h.1',
}
export type SysName = keyof typeof D
const RULES: [RegExp, SysName][] = [
  [/user|client|browser|caller|student|phone|human|approver|attacker|tenant/i, 'user'], [/cache|redis|memo|cdn|edge/i, 'cache'], [/queue|topic|broker|dlq|dead|outbox|log|stream|buffer/i, 'queue'],
  [/gateway|auth|guard|policy|proxy|limiter|firewall|vault/i, 'gate'], [/balancer|router|^lb|load.b/i, 'split'], [/model|llm|gpu|embed|agent|rerank|judge|train|infer/i, 'ai'],
  [/db|database|store|storage|index|table|replica|leader|follower|shard|registry|primary|warehouse|disk/i, 'db'], [/file|doc|bucket|object|image|report|artifact|backup/i, 'file'], [/dns|internet|network|origin|root|region/i, 'net'], [/monitor|metric|eval|dash|alert/i, 'chart'], [/worker|job|cron|sched|orchestr|tool|step|ci|build/i, 'gear'],
]
export const iconFor = (name: string): SysName => RULES.find(([r]) => r.test(name))?.[1] ?? 'server'
export const SysIcon = ({ name }: { name: SysName }) => <path d={D[name]} fill="none" stroke="currentColor" strokeWidth={1.600} strokeLinecap="round" strokeLinejoin="round" />
