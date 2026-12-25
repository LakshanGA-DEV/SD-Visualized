#@ chart burn; x=day; y=errors so far; limit=budget; title=Error budget (dashed)
#@ lanes trace; title=Trace of one slow request; unit=ms
#@ stat day:day, errors:errors, budget, used:f"{errors / budget:.0%}"
#$ you see problems before users report them ; storage and care
slo = 99.0  #? SLO in % 95..99.5 by 0.5
incident = 70  #? Errors in the incident 0..150 by 10
per_day = 10000 / 30
budget = round(10000 * (100 - slo) / 100)  #: The SLO of {slo}% allows {budget} errors in 10,000 requests
burn, errors, day, alarm = [(0, 0)], 0, 0, None
for day in range(1, 13):
    today = incident if day == 12 else [1, 2, 1, 1, 2][day % 5]
    errors += today
    burn.append((day, errors))
    if today / per_day > 14 * (100 - slo) / 100 and alarm is None:
        alarm = day  #: Day {day}: {today} errors in one day. At this speed the budget is gone within days. Wake someone up!
trace = []
spans = [("gateway", 0, 1900), ("API", 20, 1880), ("database", 40, 90), ("retrieval", 90, 200), ("model", 210, 1850)]
for service, start, end in spans:
    trace.append((service, start, end, f"{end - start} ms", "bad" if service == "model" else "b"))  #: Trace: {service} takes {end - start} ms
slowest = max(spans[2:], key=lambda s: s[2] - s[1])
line = {"time": "12:00:31", "level": "error", "request": "r-812", "service": slowest[0], "message": "slow answer", "ms": slowest[2] - slowest[1]}  #: The log of the request r-812 tells why: {line["message"]}
print(f"budget {budget}, used {errors} ({errors / budget:.0%}) after {day} days, alarm on day {alarm}")
print("slowest part:", slowest[0], slowest[2] - slowest[1], "of 1900 ms")
print(line)
