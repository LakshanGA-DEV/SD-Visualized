#@ system users>balancer>A, balancer>B, balancer>C; badge=badge; down=down; title=Load balancer
#@ lanes bars; lanes=A|B|C; title=Work of each backend; unit=ms
#@ stat strategy, request:r, failed requests:failed
#$ no single server decides ; one more part, and checks need time
strategy = "least connections"  #? Strategy: "round robin"|"least connections"
fails = "nobody"  #? Backend that fails: "nobody"|"B"|"C"
names = ["A", "B", "C"]
busy = {n: [] for n in names}
healthy, misses = {n: True for n in names}, {n: 0 for n in names}
bars, down, badge, failed, turn, finish = [], [], {}, 0, 0, 0
times = [40, 40, 300, 40, 40, 300, 40, 40, 40, 40, 40, 40]

for r, work in enumerate(times):
    now = r * 30
    if r == 4 and fails != "nobody":
        down = [fails]  #: {now} ms: backend {fails} stops working. The balancer does not know yet @{fails}!
    open_now = {n: sum(1 for end in busy[n] if end > now) for n in names}
    badge = {n: f"{open_now[n]} open" for n in names if healthy[n]}
    choices = [n for n in names if healthy[n]]
    if strategy == "round robin":
        target = choices[turn % len(choices)]
        turn += 1
    else:
        target = min(choices, key=lambda n: (open_now[n], len(busy[n])))
    if target in down:
        failed += 1
        misses[target] += 1
        healthy[target] = misses[target] < 2  #: Request {r} goes to {target} and fails. {"After 2 failures, " + target + " gets no more requests" if misses[target] >= 2 else "One failure is not enough yet"} @balancer>{target}!
        continue
    start = max([now] + busy[target])
    busy[target].append(start + work)
    finish = max(finish, start + work)
    bars.append((target, start, start + work, r, "bad" if work > 100 else "done"))  #: Request {r} ({work} ms) goes to {target}, which had {open_now[target]} open request(s) @users>balancer>{target}
print(f"{strategy}: all done after {finish} ms, failed: {failed}")
print("requests per backend:", {n: len(busy[n]) for n in names})
