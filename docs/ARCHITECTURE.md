# Architecture

## 1. Goals

1. **One source per topic.** Code, picture, notes, inputs and output come from one Python file, so they cannot disagree.
2. **Real output.** What the app shows is what Python 3.13 prints. The tests fail if the built-in engine differs.
3. **Never freeze.** All Python runs in a Web Worker with a time limit.
4. **Static.** No server, no account and no external request while you study. `vite.config.ts` writes a service worker with the list of all files and a content policy into the build.

## 2. From script to picture

```
src/content/python/SD001.py
  → engine/source.ts   splits the visible code from the comments of the app and applies the chosen values
  → py/parse.ts        text → tokens → syntax tree
  → py/interp.ts       runs one statement at a time and calls the tracer after each
  → engine/views.ts    reads the live variables and describes the pictures of this step
  → engine/run.ts      collects steps, notes, variables and output into a Trace
  → viz/Panels.tsx     draws the pictures as SVG
```

The worker sends plain data only. `worker/client.ts` keeps one job running and one waiting: a newer request replaces the waiting one, so moving a slider never builds a queue. A run that passes its limit (9 seconds, 30 to 40 for measurements) is stopped by ending the worker, and a new one starts. Measurements use a second worker.

## 3. The comments that drive the app

They are ordinary Python comments, so every file also runs with real Python.

| Comment | Meaning |
|---|---|
| `#@ kind expression; option=…` | Draw this variable as a picture |
| `#: text \|\| other text` | Note for this line. `{…}` is filled in. The second text is used when the condition is false |
| `#? Label …` | The value on this line can be changed: a range `1..9`, a choice `"a"\|"b"` or free data |
| `#$ …` | Cost or trade-off shown next to the title |
| `#% …` | Count the steps for growing inputs |
| `#~ …` | Run the script once per value and collect results |

```python
#@ system ...                          # draw a system diagram
fails = "B"  #? Backend that fails: "nobody"|"B"
#~ rate=5,10,15 ; mean latency ms:latency   # run once per value for the Benchmarks page
```

## 4. The Python engine (`src/py`)

- Whole numbers have any size, dictionaries keep their order, and error messages follow CPython.
- `random` with a seed gives the same numbers as Python, so scripts print the same in both.
- Code runs in the interpreter only. It never becomes JavaScript, and there is no way from Python to the page, the network or files. `tests/engine.test.ts` tries the usual tricks.
- Values that arrive in a shared link must be plain data. Calls and operators are refused.
- It is a subset of Python. An unknown module or feature gives a clear error.
- `lib.ts` holds library modules that are written in Python themselves, such as `statistics` and `datetime`. They leave no steps in the trace.
- A program can get a small world: lines for `input()`, files in memory and a start value for `random`. When `input()` finds no more lines, the run ends with a question. The page asks it, adds the answer and runs the program again from the start, which gives the same steps up to that point.
- `tests/reference/programs.txt` holds 172 programs with the output and the error of CPython. The tests compare the engine with them, and CI compares them with CPython again.

## 5. Other parts

| File | Task |
|---|---|
| `store.ts` | Progress, notes, bookmarks and reviews in the browser, with backup and merge |
| `content/lessons.ts` | Reads the lesson files and their quizzes |
| `content/topics.ts` | The 90 topics, modules and priorities |
| `components/Workspace.tsx` | Player, code, variables, output, questions of `input()` and the guessing game |
| `engine/explain.ts` | Turns the syntax tree of a line into a sentence |
| `engine/practice.ts` | Chooses lines that the output depends on, and checks the learner's lines by running the script |
| `components/Fill.tsx` | The page for missing lines |
| `lib/studio.ts` | The load test of the Design Studio: one event per arrival, queue and answer. No UI |
| `content/missions.ts` | The eight tasks with their traffic, goals and budget |
| `content/labs.ts` | Failure scenarios, benchmark list and projects. `tests/labs.test.ts` checks them against the scripts |
| `content/capacity.ts` | The arithmetic of the capacity planner, without any UI |
| `lib/stats.ts` | Every dashboard number, computed from the stored study log |

## 6. Add or change a topic

1. Edit `src/content/lessons/SD0xx.md` and `src/content/python/SD0xx.py`.
2. Run `python scripts/run_lessons.py` to save the output of real Python.
3. Run `npm run check`.

## 7. What runs on GitHub

| Workflow | Steps |
|---|---|
| Test, build and deploy | Lint, tests, typecheck, build, dependency audit; all scripts and reference programs with Python 3.13; deploy when Pages is on |
| Secret guard | Fails if a key, an `.env` file, a program file such as `.exe` or another sensitive file is committed |
