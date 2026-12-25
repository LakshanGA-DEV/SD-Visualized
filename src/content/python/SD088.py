#@ array a_right; title=Version A (✓ right, ✗ wrong)
#@ array b_right; at=i; mark=changed; title=Version B (gold = different from A)
#@ chart shares; x=length of the question (group); y=share; title=Inputs: test set and operation
#@ stat A:f"{score_a} of {n}", B:f"{score_b} of {n}", chance:f"{p_value:.0%}", drift:round(psi, 2)
#$ decisions with evidence ; building the test set
import math
a = "11101101110111011110"
b = "11111101011111111011"
n, i, p_value, psi = len(a), None, 1, 0
a_right, b_right, changed, shares = ["✓" if x == "1" else "✗" for x in a], ["✓" if x == "1" else "✗" for x in b], [], {}
score_a, score_b = a.count("1"), b.count("1")
better = worse = 0
for i in range(n):
    if a[i] != b[i]:
        changed.append(i)
        better += b[i] == "1"
        worse += b[i] == "0"  #: Question {i}: {"B is right, A was wrong" if b[i] == "1" else "B has got worse here! Look at this case"}
i = None
different = better + worse
p_value = min(1, 2 * sum(math.comb(different, k) for k in range(max(better, worse), different + 1)) / 2 ** different)  #: {better} better, {worse} worse. If both were equally good, chance alone would give this or more in {p_value:.0%} of all cases
print(f"A {score_a}, B {score_b} of {n}: {better} better, {worse} worse, chance {p_value:.2f}")

test_set = [0.40, 0.35, 0.20, 0.05]
operation = [0.20, 0.30, 0.30, 0.20]
shares = {"test set": list(enumerate(test_set)), "operation": list(enumerate(operation))}
psi = 0
for t, o in zip(test_set, operation):
    psi += (o - t) * math.log(o / t)  #: This group: {t:.0%} in the test set, {o:.0%} in operation. Drift so far: {psi:.2f}
print(f"drift (PSI) {psi:.2f} ->", "look closely" if psi > 0.2 else "fine")
