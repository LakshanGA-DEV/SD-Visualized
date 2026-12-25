#@ table results; cols=test|kind|result; at=-1; title=Test report
#@ stat passed:sum(r[2] == "pass" for r in results), failed:sum(r[2] != "pass" for r in results), version
#$ change without fear ; writing and care
results, version = [], "with two mistakes"

def percent_v1(right, total):
    return right / total * 100

def grade_v1(share):
    return "pass" if share * 100 > 50 else "fail"

def percent_v2(right, total):
    if total == 0:
        return 0.0
    return right / total * 100

def grade_v2(percent):
    return "pass" if percent >= 50 else "fail"

def test(name, kind, action, expected):
    try:
        got = action()
        ok = got == expected
        results.append((name, kind, "pass" if ok else f"got {got}"))  #: {kind} test "{name}": expected {expected}, got {got}
    except Exception as error:
        results.append((name, kind, type(error).__name__))  #: {kind} test "{name}": the code fails with {type(error).__name__}

def suite(percent, grade, unit):
    test("30 fails", "unit", lambda: grade(30 / unit), "fail")
    test("80 passes", "unit", lambda: grade(80 / unit), "pass")
    test("exactly 50 passes", "unit", lambda: grade(50 / unit), "pass")
    test("3 of 4 are 75%", "unit", lambda: percent(3, 4), 75.0)
    test("no questions", "unit", lambda: percent(0, 0), 0.0)
    test("1 of 4 right fails", "integration", lambda: grade(percent(1, 4)), "fail")

suite(percent_v1, grade_v1, 100)
for row in results:
    print(row)
results, version = [], "repaired"  #: Repair the mistakes, and run all tests again
suite(percent_v2, grade_v2, 1)
print("after the repair:", sum(r[2] == "pass" for r in results), "of", len(results), "pass")
