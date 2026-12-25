#@ stat plan:plan, rows in the table:n, matching rows:matching, cost scan:scan, cost index:with_index
#@ chart costs; x=matching rows; y=cost; title=Cost of both plans
#@ array window; at=probe:mid - lo0; title=Index around the search position
#$ log n instead of n ; space, and slower writes
#~ matching=1,10,100,500,1000,2500,5000 ; full scan:scan, index:with_index
import bisect
n = 10000  #? Rows in the table 1000..20000 by 1000
matching = 1  #? Matching rows 1..5000
index = [(f"user{i:05d}@uni.edu", i) for i in range(n)]
target = f"user{n * 2 // 3:05d}@uni.edu"
lo, hi, steps, mid, lo0, window = 0, n - 1, 0, 0, 0, []
while lo <= hi:
    mid = (lo + hi) // 2
    lo0 = max(0, mid - 4)
    window = [key[4:9] for key, row in index[lo0:mid + 5]]
    steps += 1  #: Step {steps}: compare with entry {mid}. {hi - lo + 1} entries are still possible
    if index[mid][0] == target:
        break  #: Found after {steps} comparisons. The index points to row {index[mid][1]}
    if index[mid][0] < target:
        lo = mid + 1
    else:
        hi = mid - 1

def cost(rows):
    return n, round(steps + rows * 4)

scan, with_index = cost(matching)  #: Reading a row through the index means jumping, here counted as 4 per row
plan = "Index Scan" if with_index < scan else "Seq Scan"  #: Scan: {scan}. Index: {with_index}. The planner chooses "{plan}" for {matching} matching row(s)
points = [1, n // 20, n // 10, n // 5, n // 4, n // 3, n // 2]
costs = {"full scan": [(r, cost(r)[0]) for r in points], "index": [(r, cost(r)[1]) for r in points]}  #: The more rows match, the less the index helps. At about a quarter of the table, the lines cross here
print("comparisons: full scan up to", n, " index", steps)
print("plan:", plan)
for rows in (1, n // 10, n // 2):
    a, b = cost(rows)
    print(f"{rows:>5} matching rows -> {'index' if b < a else 'full scan'}")
