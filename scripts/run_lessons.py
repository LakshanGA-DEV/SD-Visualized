"""Run every lesson script with real Python and save what it prints.

    python scripts/run_lessons.py           run all scripts and rewrite src/content/outputs.json
    python scripts/run_lessons.py --check   run all and fail if an output differs from the saved one

With --check it also runs the programs in tests/reference, which the app's own Python must agree with.
"""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "src/content/python"
SAVED = ROOT / "src/content/outputs.json"
PROGRAMS = ROOT / "tests/reference/programs.txt"


def run(path):
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    r = subprocess.run([sys.executable, "-W", "error", str(path)], capture_output=True, text=True, encoding="utf-8", env=env, timeout=60)
    return path.stem, r.returncode, r.stdout.rstrip(), r.stderr



def programs():
    """Yields number, code, expected output and expected error of every reference program."""
    for part in re.split(r"^### program ", PROGRAMS.read_text(encoding="utf-8"), flags=re.M)[1:]:
        number, rest = part.split("\n", 1)
        code, rest = re.split(r"^### prints\n", rest, maxsplit=1, flags=re.M)
        out, error = re.split(r"^### stops with ", rest, maxsplit=1, flags=re.M)
        yield number, code, out, error.strip()


def reference(program):
    number, code, out, error = program
    r = subprocess.run([sys.executable, "-W", "ignore", "-c", code], capture_output=True, text=True, encoding="utf-8", input="", env={**os.environ, "PYTHONIOENCODING": "utf-8"}, timeout=60)
    last = [line for line in r.stderr.splitlines() if line and not line[0].isspace()]
    got = last[-1] if r.returncode and last else "no error"
    same = got.split(":")[0] == error if error in ("SyntaxError", "IndentationError") else got == error
    return number, r.stdout.rstrip("\n") == out.rstrip("\n") and same


def main():
    check = "--check" in sys.argv[1:]
    with ThreadPoolExecutor(os.cpu_count()) as pool:
        results = list(pool.map(run, sorted(SCRIPTS.glob("*.py"))))
    saved = json.loads(SAVED.read_text(encoding="utf-8")) if SAVED.exists() else {}
    fresh, bad = {}, 0
    for code, status, out, err in results:
        fresh[code] = out
        if status or (check and saved.get(code) != out):
            bad += 1
            print(f"{code} failed\n{err}" if status else f"{code} prints something else than the saved output")
    if not check and not bad:
        SAVED.write_text(json.dumps(fresh, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(results) - bad} of {len(results)} scripts fine")
    if check:
        with ThreadPoolExecutor(os.cpu_count()) as pool:
            compared = list(pool.map(reference, programs()))
        wrong = [number for number, fine in compared if not fine]
        print(f"{len(compared) - len(wrong)} of {len(compared)} reference programs fine", *wrong)
        bad += len(wrong)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
