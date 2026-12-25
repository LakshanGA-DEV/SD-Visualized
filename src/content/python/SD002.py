#@ bars latencies; mark=[i for i in range(len(latencies)) if latencies[i] > limit]; title=Answer times in ms (gold = over the limit)
#@ stat average:average, p95:p95, limit, requirement met:ok
#$ a goal you can check ; stricter numbers cost money
def percentile(values, p):
    ranked = sorted(values)
    index = -(-len(ranked) * p // 100) - 1
    return ranked[index]

limit = 800  #? Limit in ms 200..2000 by 100
latencies = [210, 250, 240, 300, 280, 260, 310, 290, 230, 270, 320, 250, 300, 280, 240, 260, 330, 290, 1900, 2200]  #: 20 answers were measured
average = sum(latencies) // len(latencies)  #: The average is {average} ms. That looks fine
p95 = percentile(latencies, 95)  #: But 1 in 20 answers takes {p95} ms or longer
ok = p95 <= limit  #: p95 {p95} ms against the limit of {limit} ms: met = {ok}
print("average", average, "ms, p95", p95, "ms, requirement met:", ok)
minutes = 30 * 24 * 60
for target in (99, 99.9, 99.99):  #: Another quality: {target}% availability allows {minutes * (100 - target) / 100:.1f} minutes down per month
    print(f"{target}% available = {minutes * (100 - target) / 100:.1f} minutes down per month")
