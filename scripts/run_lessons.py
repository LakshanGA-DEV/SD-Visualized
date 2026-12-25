"""Run every lesson script with real Python and save what it prints.

    python scripts/run_lessons.py           run all scripts and rewrite src/content/outputs.json
    python scripts/run_lessons.py --check   run all and fail if an output differs from the saved one
"""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "src/content/python"
SAVED = ROOT / "src/content/outputs.json"


def run(path):
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    r = subprocess.run([sys.executable, "-W", "error", str(path)], capture_output=True, text=True, encoding="utf-8", env=env, timeout=60)
    return path.stem, r.returncode, r.stdout.rstrip(), r.stderr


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
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
