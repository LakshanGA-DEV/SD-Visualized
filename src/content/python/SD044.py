#@ lanes bars; title=Red = query, gray = waits for the other; unit=ms
#@ stat coalescing:coalesce, queries:queries, slowest answer ms:slowest
#$ 1 query instead of n ; all depend on one request
#~ arrivals=1,2,4,8,12,16 ; without coalescing:arrivals, with coalescing:1
coalesce = True  #? Coalesce equal requests: True|False
arrivals = 8  #? Requests at the same moment 1..16
in_flight, bars, queries, slowest = {}, [], 0, 0

def query_time(running):
    return 100 + 25 * max(0, running - 2)

starts = [round(i * 30 / arrivals) for i in range(arrivals)]
load = 1 if coalesce else arrivals
for i in range(arrivals):
    time, lane = starts[i], f"request {i + 1}"
    if coalesce and "bread" in in_flight:
        done = in_flight["bread"]
        bars.append((lane, time, done, "wait", "dim"))  #: Request {i + 1} at {time} ms: someone is already fetching this. Wait for that result
    else:
        queries += 1
        done = time + query_time(load)
        in_flight["bread"] = done
        bars.append((lane, time, done, "query", "bad"))  #: Request {i + 1} at {time} ms misses the cache and starts a query. Queries so far: {queries}
    slowest = max(slowest, done - time)
print("queries at the database:", queries)
print("slowest answer:", slowest, "ms")
print("without coalescing:", arrivals, "queries,", query_time(arrivals), "ms each")
