# Changelog

## Unreleased

### New

- A landing page at `/landing.html`, linked from the footer.

## 1.1.0: write it yourself

### New

- **In plain words:** a sentence for the line that is running, also for your own programs.
- **Guess the next value** in the player.
- **Fill the gaps:** every script can be practised with missing lines, checked by running it.
- **`input()`** in the playground and the editor. Random numbers there now differ from run to run.
- **Design Studio:** build an architecture, load-test it for a simulated minute and solve eight tasks within a budget.
- Much more Python: `match`, enums, inheritance from built-in types, descriptors, more of the standard library, and the wording of Python's own error messages.
- Works offline and can be installed. A content policy allows only files of the app itself.

### Fixed

- **Python engine:** compared with CPython on 187 programs. Before, 62 of the first 108 differed somewhere or stopped. Now 172 agree completely, and the others use parts that are not available or differ in a detail such as the last digit. Examples: `1.0 // 0.1`, `d.keys()` read twice, `break` outside a loop, a class with its own iterator, positions in text with emoji, rounding in `format()` and `round()`.
- A program that stops with an error inside a function shows that function and its variables, not the main program.
- Pressing *Run* again on unchanged code runs it again.
- Damaged data in the browser storage no longer stops the app. What makes sense is kept.
- Two open tabs no longer overwrite each other's progress.
- The study log keeps 2,000 entries instead of 400, so long periods are counted completely.
- The search button has a name for screen readers on a phone.
- The number boxes of the capacity planner can be emptied and typed into freely.
- Benchmarks: a comma at the end of your own values no longer adds a zero, and wrong values are named.
- Lessons: SD033 and SD038 link to the right DSA topics.

## 1.0.0: first release

- 90 lessons in 9 modules, each with a runnable Python simulation, a worked example, practice and a quiz.
- Simulator with a player, live variables, own values, shared links and an editor.
- Failure Lab with 14 failures, each run without and with its protection.
- Benchmarks for 29 topics, with your own values if you like.
- Capacity planner with every line of the calculation.
- Evaluations, projects, reviews, analytics, playground and settings.
- Progress in the browser with backup and restore.
- Works on a phone, with the keyboard and with reduced motion.
