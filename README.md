# SD Visualizer

[![MIT License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**System design you can run, break and measure.** 90 topics from requirements to AI systems, each with a lesson and a live simulation in the browser. No server, no account, no upload, and it also works offline.

![Overview with the study numbers, the globe of 90 topics and the recent activity](docs/screenshots/overview.webp)

*The screenshots show sample progress. A new visitor starts at zero.*

**[Live demo](https://sd-visualizer-beta.vercel.app/)** · **[See it in action](docs/screenshots)**: screenshots of the main pages.

## Landing page

Open `/landing.html` in the app or the live demo. Everything on it moves and can be tried out.

![SD Visualizer landing page](docs/screenshots/landing-page.webp)

<details>
<summary>On a phone</summary>

<img src="docs/screenshots/landing-page-phone.webp" alt="SD Visualizer landing page on a phone" width="300">

</details>

## What is inside

| Page | What you do there |
|---|---|
| **Overview** | Your study numbers, recent activity and a globe on which each of the 90 points is one topic. |
| **Topics** | 90 lessons in 9 modules (SD001–SD090). Each has the intuition, why it exists, how it works, a worked example, the trade-offs, where real projects use it, common mistakes, practice and a quiz. |
| **Simulator** | A small system runs step by step: requests travel, servers fail, queues fill up. Change the values, or change the code itself. |
| **Fill the gaps** | Lines of the script are missing. Write them and let the program check them. |
| **Design Studio** | Build an architecture from servers, cache, read copies, queue, workers and a rate limiter, and send a crowd to it. Eight tasks with goals and a budget, and a free mode. |
| **Failure Lab** | 14 classic failures. Each runs twice, without protection and with it, so you see the damage and the fix. |
| **Benchmarks** | 29 systems run for a row of values. See where latency, errors or cost start to bend, or enter your own values. |
| **Capacity** | From users to requests per second, servers, storage and model cost, with every line of the calculation. |
| **Evaluations** | The quizzes with your results per module. |
| **Projects** | Four larger builds and nine module tasks with checklists for the evidence. |
| **Reviews and analytics** | What is due again, and how much you studied. |
| **Playground** | An empty page that visualizes your own Python. |

### The simulator

![Load balancer with one failed server, the code and the current step](docs/screenshots/simulator.webp)

![Lesson on idempotency and deduplication](docs/screenshots/lesson.webp)

### Learn to write it yourself

- **In plain words.** Under the code stands what the current line does, for every line you run, your own programs included. The sentence is built from the structure of the code by fixed rules.
- **Guess the next value.** The player asks what a variable will be before it shows the next step.
- **Fill the gaps.** Some lines of the script are missing. You write them, and the program is run to check them, so every solution that works counts. Hints say the line in words first.
- **`input()` works.** A program of your own stops, asks you, and goes on with your answer.

### Design it

![Design Studio: the load test of an architecture with a cache, read copies and a queue](docs/screenshots/studio.webp)

One minute of traffic is simulated request by request. The result names the bottleneck and leads to the lesson about it.

### Break it, measure it, plan it

![Failure Lab: a lost payment answer charges the customer twice, an idempotency key prevents it](docs/screenshots/failures.webp)

![Latency and throughput measured for a growing number of requests](docs/screenshots/benchmarks.webp)

![Capacity planner with the assumptions and the calculation](docs/screenshots/capacity.webp)

### Topics and results

![List of all topics with their quiz result and status](docs/screenshots/topics.webp)

![Results per module and their distribution](docs/screenshots/evaluations.webp)

![Study steps and right answers per day](docs/screenshots/analytics.webp)

### On a phone

![Overview, simulator and Design Studio on a phone](docs/screenshots/phone.webp)

## How progress is stored

- Reading a lesson, watching a run to its last step and answering the quiz are recorded by themselves.
- A topic is **mastered** when you tick its four steps: explain, implement, apply, retain.
- After a quiz the topic comes back for review after 1, 3, 7, 21 and 60 days. Fewer than two thirds right sends it back to the first step.
- Nothing reminds you unless you want it: the red dot on the bell is off until you switch it on, on the Reviews page.
- Two open tabs share the same progress and do not overwrite each other.
- Everything stays in your browser. A backup file moves it to another device, and restoring never replaces newer work with older work.

## How the numbers are checked

| Check | Where |
|---|---|
| All 90 scripts run in real Python 3.13, and the output shown in the app is that output | `scripts/run_lessons.py --check` |
| The built-in Python engine prints exactly the same as real Python for all 90 scripts, a broad language test and 172 small programs, error messages included | `tests/content.test.ts`, `tests/exercises.test.ts` |
| Every script runs without an error for the smallest and largest value of each slider and for every option | `tests/content.test.ts` |
| All 14 failures do damage without their protection and none with it | `tests/labs.test.ts` |
| Every task of the Design Studio can be solved within its budget, and not with the design you start with | `tests/studio.test.ts` |
| The capacity planner gives the numbers of lesson SD005 | `tests/labs.test.ts` |
| Every number on the dashboard comes from the stored study log, and is empty without one | `tests/labs.test.ts` |
| Every line of every script gets a sentence in plain words, and the gaps of every script can be solved, but not left empty | `tests/exercises.test.ts` |
| Every page renders, reviews fall on the right day, damaged data is repaired and a damaged backup is refused | `tests/render.test.tsx`, `tests/store.test.ts` |

923 automated tests run on every push.

### What is simplified

- **The systems are models.** A server, a queue or a network is a few lines of Python with a simulated clock. The behaviour is the real idea (a stampede, a split brain, a retry storm), but the milliseconds are chosen for teaching and are not measurements of a product.
- **The Design Studio is an exercise.** Its times and points are chosen so that each idea shows its effect. They are listed on the page and are not prices or measurements of a real product.
- **The capacity planner is a first estimate.** It multiplies averages and adds a reserve. A load test has the last word.
- **The Python is a subset.** The engine covers functions, classes with inheritance and special methods, dataclasses, enums, generators, `match`, exceptions, f-strings and the parts of the standard library a learner meets first, such as `math`, `random`, `collections`, `heapq`, `itertools`, `re`, `json`, `datetime` and `statistics`. Not available: `async`, threads, complex numbers, `decimal`, metaclasses, the internet and installed packages such as NumPy. Files exist only while the program runs.
- **Steps are not seconds.** One step is one executed statement or loop round. That makes growth easy to compare and gives the same number on every computer, but it is not a running time.

## Run it locally

```bash
git clone https://github.com/LakshanGA-DEV/SD-Visualized.git
cd SD-Visualized
npm install
npm run dev        # http://localhost:5173
npm run check      # lint, tests, typecheck and build
```

Requires Node 20.19+ or 22.12+ (24 recommended).

To run the lesson scripts with real Python (3.13, no packages needed):

```bash
python scripts/run_lessons.py --check    # fails if any output changed, also checks the 172 programs
python scripts/run_lessons.py            # rewrites src/content/outputs.json
```

## Use it offline

The first visit of the built app keeps a copy of all files (about 2 MB) in the browser. After that it opens without a connection, and the browser can install it like an app. An update is loaded the next time you open it with a connection.

## Put it online

1. Open **Settings → Pages** in the GitHub repository and set **Source** to **GitHub Actions**.
2. Run the *Test, build and deploy* workflow again (or push to `main`).

Until Pages is switched on, the workflow runs every check and skips only the deploy step. The site is static: no server, database or API keys.

## How it is built

```
            ┌───────────────────────── main thread ─────────────────────────┐
 pages ──►  │ Workspace ──► client: the latest run wins, 9 s time limit      │
            │ Stage: note · pictures · player     Code · Variables · Output  │
            └───┬─────────────────────────────────────▲──────────────────────┘
                │ postMessage {script, values, mode}  │ Trace {steps, output, error}
            ┌───▼─────────────────── Web Worker ──────┴──────────────────────┐
            │ source.ts   reads the script and its #@ #: #? comments         │
            │ src/py      parses and runs the Python, one statement at a time│
            │ views.ts    turns live variables into pictures for each step   │
            └────────────────────────────────────────────────────────────────┘
```

**The script is the single source.** The code you read, the picture you watch, the numbers in the output and the inputs you can change all come from the same Python file. More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Release notes are in [CHANGELOG.md](CHANGELOG.md).

| Layer | Choice |
|---|---|
| Build | Vite 8, TypeScript 7 |
| UI | React 19, React Router 7 (hash routes, so any static host works), Zustand |
| Engine | A Python interpreter in plain TypeScript, in a Web Worker with a time limit |
| Drawing | Hand-written SVG, no chart library |
| Tests | Vitest, Oxlint, saved output from Python 3.13 |
| CI/CD | GitHub Actions → GitHub Pages |
