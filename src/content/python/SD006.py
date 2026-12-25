#@ lanes bars; title=Who works on which request (gold = it had to wait); unit=ms
#@ stat request:n, waited:waited, latency, longest wait:longest
#@ hbar summary; title=Result
#$ you know which number to improve ; more workers cost money
#~ rate=5,10,15,18,20,25,30 ; mean latency ms:round(mean_latency), finished per second:round(throughput, 1)
rate = 25  #? Requests per second 5..40
workers = 4  #? Workers 1..8
work = 200  #? Work per request in ms 50..400 by 50
free = [0] * workers
bars, latencies, longest = [], [], 0
total = 16
for n in range(total):
    arrive = n * 1000 // rate
    w = free.index(min(free))
    start = max(arrive, free[w])
    waited = start - arrive
    free[w] = start + work
    bars.append((f"worker {w + 1}", start, start + work, n, "cur" if waited else "done"))
    latency = waited + work
    longest = max(longest, waited)
    latencies.append(latency)  #: Request {n} arrives at {arrive} ms, waits {waited} ms, done after {latency} ms
mean_latency = sum(latencies) / total
throughput = total / (max(free) / 1000)
summary = {"mean latency (ms)": round(mean_latency), "limit per second": workers * 1000 // work, "asked per second": rate}
print("mean latency", round(mean_latency), "ms")
print("possible:", workers * 1000 / work, "per second, asked:", rate)
print("workers needed by Little's law:", rate * work / 1000)
