#@ lanes bars; title=Gray = waiting, green = on the GPU; unit=ms
#@ stat batches:batches, last answer ms:finish, average latency ms:round(average)
#$ much more throughput ; a short wait for each request
#~ size=1,2,4,8,16 ; all done ms:finish, average latency ms:round(average)
size = 8  #? Largest batch 1..16
max_wait = 30  #? Wait at most … ms 0..100 by 10
arrivals = [i * 9 for i in range(16)]
bars, batches, finish, average = [], 0, 0, 0
gpu_free, i, latencies = 0, 0, []

while i < len(arrivals):
    first = max(arrivals[i], gpu_free)
    start = first
    if sum(a <= first for a in arrivals[i:]) < size:
        full = arrivals[i + size - 1] if i + size - 1 < len(arrivals) else 10 ** 9
        start = min(full, max(first, arrivals[i] + max_wait))
    group = [j for j in range(i, len(arrivals)) if arrivals[j] <= start][:size]
    duration = 40 + 4 * len(group)
    end = start + duration
    batches += 1
    for j in group:
        bars.append((f"request {j + 1}", arrivals[j], start, "", "dim"))
        bars.append((f"request {j + 1}", start, end, f"batch {batches}", "done"))
        latencies.append(end - arrivals[j])
    gpu_free = finish = end
    average = sum(latencies) / len(latencies)
    i += len(group)  #: Batch {batches} starts at {start} ms with {len(group)} request(s) and takes {duration} ms. Per request only {duration / len(group):.0f} ms of GPU time
print(f"{len(arrivals)} requests in {batches} batches, done after {finish} ms, average latency {average:.0f} ms")
print("one by one the GPU can do", round(1000 / 44), "per second, in full batches of 8:", round(8000 / 72))
weights = 7e9 * 2 / 1e9  #: 7 billion parameters with 2 bytes each need {weights:.0f} GB, before the first request
kv = 2 * 32 * 8 * 128 * 2  #: Each token of a running text needs {kv / 1024:.0f} KB more: 2 × 32 layers × 8 heads × 128 numbers × 2 bytes
memory = 24
room = (memory - weights) * 1e9 / kv  #: Memory of a {memory} GB GPU: {weights:.0f} GB weights. The rest holds about {room:,.0f} tokens of KV cache for all running requests
print(f"weights {weights:.0f} GB, KV cache {kv / 1024:.0f} KB per token, room for {room:,.0f} tokens")
