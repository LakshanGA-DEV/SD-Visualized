#@ chart curves; x=machines; y=speed-up; limit=1 / serial; title=Speed-up (dashed: the limit)
#@ stat machines:n, speed-up:round(speed, 1), used of what you pay:f"{speed / n:.0%}"
#@ hbar price; title=Cost per 1,000 requests per second
#$ more capacity ; coordination, and a part that cannot be split
#~ percent=1,2,5,10,20,30 ; speed-up with 16 machines:round(1 / (percent / 100 + (1 - percent / 100) / 16), 1), limit:round(100 / percent, 1)
percent = 5  #? Part that cannot be split in % 1..30
serial = percent / 100
curves = {"ideal": [], "real": []}
speed, n = 1, 1
for n in [1, 2, 4, 8, 16, 32, 64]:
    speed = 1 / (serial + (1 - serial) / n)
    if n <= 32:
        curves["ideal"].append((n, n))
    curves["real"].append((n, round(speed, 2)))  #: {n} machine(s): {speed:.1f} times as fast. {speed / n:.0%} of what you pay is used
print(f"{percent}% cannot be split: 8 machines = {1 / (serial + (1 - serial) / 8):.1f}x, 64 machines = {speed:.1f}x, limit {1 / serial:.0f}x")
machines = {"small": (1000, 1), "medium": (2100, 2), "large": (4000, 5), "huge": (7000, 14)}
price = {}
for name, (capacity, cost) in machines.items():
    price[name] = round(cost / capacity * 1000, 2)  #: The {name} machine costs {price[name]} per 1,000 requests per second
best = min(price, key=price.get)
print("cheapest per request:", best, price)
print("6,000 per second: 1 huge =", machines["huge"][1], " or 6 small =", 6 * machines["small"][1])
