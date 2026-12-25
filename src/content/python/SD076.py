#@ chart curve; x=requests per second; y=ms; title=Latency under load
#@ hbar profile; at=worst; title=Where the time goes (ms)
#@ stat load:f"{share:.0%}", latency ms:round(latency), finished per second:min(rate, capacity)
#$ you know the limit before your users do ; realistic test data
#~ capacity=50,100,150,200 ; safe load at 70%:round(capacity * 0.7), ms at that load:round(1000 / capacity / 0.3, 1)
capacity = 100  #? What the server can do per second 50..200 by 10
work = 1000 / capacity
curve, latency, share, rate = [], work, 0, 0
for percent in [10, 30, 50, 70, 80, 90, 95, 99]:
    rate = capacity * percent // 100
    share = percent / 100
    latency = work / (1 - share)
    curve.append((rate, round(latency, 1)))  #: {rate} per second ({percent}% load): {latency:.0f} ms
for rate_, ms in curve:
    print(f"{rate_:>4} per second: {ms:>7.1f} ms")

profile = {"parse the request": 3, "log in": 6, "search": 72, "format": 15, "other": 4}
total = sum(profile.values())
worst = max(profile, key=profile.get)  #: The profiler shows: "{worst}" takes {profile[worst]} of {total} ms
gains = {}
for part, ms in profile.items():
    faster = total - ms / 2
    gains[part] = round((total / faster - 1) * 100)  #: "{part}" twice as fast: {total} → {faster:g} ms, {gains[part]}% more throughput
print("twice as fast brings in %:", gains)
profile["search"] = 18
worst = max(profile, key=profile.get)
print("after the repair of the search:", sum(profile.values()), "ms, largest part now:", worst)
