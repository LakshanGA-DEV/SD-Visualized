// Fixed lists for the lab pages. The tests check them against the lesson scripts.

/** Lessons whose script has a "#~" line, so the Benchmarks page can run it for several values. */
export const SWEEPS = ['SD005', 'SD006', 'SD007', 'SD008', 'SD009', 'SD017', 'SD022', 'SD026', 'SD027', 'SD029', 'SD033', 'SD040', 'SD041', 'SD043', 'SD044', 'SD046', 'SD048', 'SD049', 'SD054', 'SD061', 'SD065', 'SD066', 'SD070', 'SD074', 'SD076', 'SD080', 'SD083', 'SD084', 'SD090'] as const

/** One failure, once without and once with protection. `bad` and `good` are inputs of the lesson script, `harm` finds the damage in its output, `only` picks the lines to show. */
export interface Scenario { id: string; code: string; title: string; risk: 'High' | 'Medium' | 'Low'; what: string; bad: Record<string, string>; good: Record<string, string>; fix: string; harm: RegExp; only?: RegExp }
export const SCENARIOS: Scenario[] = [
  { id: 'race', code: 'SD028', title: 'Two withdrawals at once', risk: 'High', what: 'Both read the balance before either of them writes.', bad: { use_lock: 'False' }, good: { use_lock: 'True' }, fix: 'A lock around read, check and write', harm: /WRONG/, only: /balance/ },
  { id: 'deadlock', code: 'SD028', title: 'Two locks, opposite order', risk: 'High', what: 'Each one holds the lock that the other needs.', bad: { same_order: 'False' }, good: { same_order: 'True' }, fix: 'Everybody takes the locks in the same order', harm: /nobody can continue/, only: /deadlock/ },
  { id: 'lost-update', code: 'SD035', title: 'Two sales overwrite each other', risk: 'High', what: 'Read, compute and write are three separate steps.', bad: { method: '"nothing"' }, good: { method: '"version check"' }, fix: 'A version check on each write', harm: /LOST UPDATE/ },
  { id: 'retry-pay', code: 'SD059', title: 'The payment answer gets lost', risk: 'High', what: 'The client repeats the payment because it heard nothing.', bad: { use_key: 'False' }, good: { use_key: 'True' }, fix: 'An idempotency key', harm: /taken: (?!100\b)\d+/ },
  { id: 'foreign-doc', code: 'SD078', title: 'Changing the number in the address', risk: 'High', what: 'A logged-in student asks for a document of someone else.', bad: { check_owner: 'False' }, good: { check_owner: 'True' }, fix: 'An ownership check on every request', harm: /notes: True/ },
  { id: 'injection', code: 'SD089', title: 'An order hidden in a document', risk: 'High', what: 'The model reads a sentence and wants to follow it.', bad: { protection: 'False' }, good: { protection: 'True' }, fix: 'Rights checked outside the model', harm: /stranger: [1-9]/ },
  { id: 'crash-write-back', code: 'SD042', title: 'The cache crashes', risk: 'High', what: 'The newest values were only in the cache.', bad: { strategy: '"write-back"', crash: 'True' }, good: { strategy: '"cache-aside"', crash: 'True' }, fix: 'Write the database first', harm: /LOST/ },
  { id: 'early-ack', code: 'SD063', title: 'A worker crashes in the middle', risk: 'Medium', what: 'The message was confirmed before the work was done.', bad: { mode: '"at most once"' }, good: { mode: '"at least once + ids"' }, fix: 'Confirm after the work and remember the ids', harm: /lost \[\d/ },
  { id: 'dual-write', code: 'SD068', title: 'Saved, but nobody was told', risk: 'Medium', what: 'The program crashes between the database and the broker.', bad: { use_outbox: 'False' }, good: { use_outbox: 'True' }, fix: 'A transactional outbox', harm: /missing events: \['/ },
  { id: 'split', code: 'SD056', title: 'The network breaks in two', risk: 'Medium', what: 'Both halves pay out from the same account.', bad: { choice: '"AP"' }, good: { choice: '"CP"' }, fix: 'Refuse where the balance cannot be checked', harm: /below zero/ },
  { id: 'memory-session', code: 'SD047', title: 'The next request goes to another server', risk: 'Medium', what: 'The login was only in the memory of the first server.', bad: { where: '"server memory"' }, good: { where: '"shared store"' }, fix: 'Sessions in a shared store', harm: /please log in/ },
  { id: 'stampede', code: 'SD044', title: 'A popular entry expires', risk: 'Medium', what: 'Many requests start the same slow query together.', bad: { coalesce: 'False' }, good: { coalesce: 'True' }, fix: 'One request fetches, the others wait', harm: /database: (?!1\b)\d+/ },
  { id: 'retry-wave', code: 'SD058', title: 'Everybody retries together', risk: 'Low', what: 'All clients wait for exactly the same time.', bad: { jitter: 'False' }, good: { jitter: 'True' }, fix: 'A random part in the waiting time', harm: /peak: (1[5-9]|[2-9]\d)/ },
  { id: 'old-read', code: 'SD055', title: 'The new value disappears again', risk: 'Low', what: 'Each read goes to another copy of the data.', bad: { mode: '"any copy"' }, good: { mode: '"always the same copy"' }, fix: 'Read from one copy', harm: /back in time: True/ },
]

/** The four milestones of the curriculum. `modules` are the System Design modules, `dsa` the ones from the other app. */
export interface Project { id: string; name: string; what: string; modules: string[]; dsa: string }
const S = (...n: number[]) => n.map(i => `S0${i}`)
export const PROJECTS: Project[] = [
  { id: 'P1', name: 'Efficient data-processing toolkit', what: 'Build a Python toolkit for deduplication, aggregation, search and sorting. Test correctness and compare runtime and memory as datasets grow.', modules: S(1, 2), dsa: 'DSA 01 to 04' },
  { id: 'P2', name: 'Model prediction service', what: 'Serve a trained model behind a validated API with persistent metadata, caching, tests and basic monitoring. Document the latency and failure trade-offs.', modules: S(2, 3, 4, 5, 8, 9), dsa: 'DSA 02, 03 and 05' },
  { id: 'P3', name: 'Document retrieval assistant', what: 'Build document ingestion, retrieval and grounded answers. Evaluate retrieval quality, response latency, source integrity and access control.', modules: S(4, 5, 7, 8, 9), dsa: 'DSA 02 and 05 to 07' },
  { id: 'P4', name: 'Durable agentic study platform', what: 'Design a dependency-aware agent workflow with explicit state, bounded tool calls, retries, authorization, evaluation and recoverable background jobs.', modules: S(1, 2, 3, 4, 5, 6, 7, 8, 9), dsa: 'DSA 03 and 05 to 07' },
]
/** What the curriculum asks for before a project counts as complete. */
export const EVIDENCE = ['Design brief and architecture diagram', 'Version-controlled implementation', 'Repeatable tests and evaluation results', 'Failure cases and documented improvements', 'Deployment or reproducible local run'] as const
