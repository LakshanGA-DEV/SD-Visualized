#@ lanes blocking; title=One after the other; unit=ms; end=440
#@ lanes overlap; title=Async: compute (blue), wait (gray); unit=ms; end=440
#@ stat one after the other:total_blocking, async:total_async
#$ waiting time is used ; code must never block
#~ compute=5,10,20,40,60,80,100 ; one after the other ms:total_blocking, async ms:total_async
compute = 10  #? Computing per request in ms 5..100 by 5
wait = 90  #? Waiting per request in ms 0..200 by 10
requests = 4
blocking, overlap = [], []
total_blocking = total_async = 0
for r in range(requests):
    lane = f"request {r + 1}"
    blocking.append((lane, total_blocking, total_blocking + compute, "", "b"))
    blocking.append((lane, total_blocking + compute, total_blocking + compute + wait, "", "dim"))
    total_blocking += compute + wait  #: Request {r + 1} waits, and everybody else waits with it. Finished at {total_blocking} ms
cpu_free = 0
ready = []
for r in range(requests):
    lane = f"request {r + 1}"
    half = compute / 2
    overlap.append((lane, cpu_free, cpu_free + half, "", "b"))
    cpu_free += half
    overlap.append((lane, cpu_free, cpu_free + wait, "", "dim"))
    ready.append((cpu_free + wait, lane, half))  #: Request {r + 1} starts its wait at {cpu_free:g} ms. The CPU is free for the next one
for done, lane, half in ready:
    start = max(done, cpu_free)
    overlap.append((lane, start, start + half, "", "b"))
    cpu_free = start + half
    total_async = cpu_free  #: {lane} finishes its last part at {cpu_free:g} ms
print("one after the other:", total_blocking, "ms")
print("async:", f"{total_async:g} ms, {total_blocking / total_async:.1f} times faster")
