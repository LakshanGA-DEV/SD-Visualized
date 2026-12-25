#@ bars level; at=now:len(level) - 1; title=Tokens in the bucket over time
#@ lanes bars; lanes=token bucket|leaky bucket; title=When requests are let through; unit=s
#@ stat second:now, tokens:round(tokens, 1), refused:refused
#$ bursts are possible, floods are not ; two numbers to choose
#~ capacity=1,2,3,5,8,10 ; passed at once:passed, refused
rate = 1  #? Tokens per second 1..5
capacity = 5  #? Capacity 1..10
arrivals = [6, 6, 6, 6, 6, 6, 6, 9, 9, 9, 9, 14]
tokens, last, now, refused, passed = capacity, 0, 0, 0, 0
level, bars = [tokens], []

for now in arrivals:
    tokens = min(capacity, tokens + (now - last) * rate)
    last = now
    if tokens >= 1:
        tokens -= 1
        passed += 1
        bars.append(("token bucket", now + 0.12 * (passed % 6), now + 0.12 * (passed % 6) + 0.1, "", "done"))
        level.append(tokens)  #: Second {now}: a token is there, so the request passes at once. {tokens} left
    else:
        refused += 1
        level.append(tokens)  #: Second {now}: the bucket is empty. Refuse with 429

print(f"token bucket: {passed} pass at once, {refused} refused")
next_free, waits, dropped = 0, [], 0
for now in arrivals:
    start = max(now, next_free)
    if (start - now) * rate >= capacity:
        dropped += 1
        continue
    next_free = start + 1 / rate
    waits.append(start - now)
    bars.append(("leaky bucket", start, start + 0.6 / rate, "", "a"))  #: Leaky bucket: the request of second {now} leaves at second {start:g}, after waiting {start - now:g} s
print(f"leaky bucket: {len(waits)} pass, longest wait {max(waits):g} s, {dropped} refused")
