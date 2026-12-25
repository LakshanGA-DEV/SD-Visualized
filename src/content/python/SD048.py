#@ lanes bars; lanes=fixed window|sliding window; title=Allowed (green) and refused (red); unit=s
#@ queue recent; title=Sliding window: times of the last requests
#@ stat second:now, fixed window count:count, sliding window count:len(recent), allowed fixed:allowed["fixed"], allowed sliding:allowed["sliding"]
#$ fair use, bounded cost ; a counter per user
#~ limit=1,2,3,4,5,6,8,10 ; allowed fixed:allowed["fixed"], allowed sliding:allowed["sliding"]
from collections import deque
limit = 5  #? Allowed per 60 seconds 1..10
window = 60
bars, recent, allowed = [], deque(), {"fixed": 0, "sliding": 0}
count, current, now = 0, 0, 0

for now in [55, 56, 57, 58, 59, 60, 61, 62, 63, 64]:
    if now // window != current:
        current, count = now // window, 0  #: Second {now}: a new minute begins. The fixed window starts again at 0
    if count < limit:
        count += 1
        allowed["fixed"] += 1
        bars.append(("fixed window", now - 54, now - 53.2, "", "done"))
    else:
        bars.append(("fixed window", now - 54, now - 53.2, "", "bad"))
    while recent and recent[0] <= now - window:
        recent.popleft()
    if len(recent) < limit:
        recent.append(now)
        allowed["sliding"] += 1
        bars.append(("sliding window", now - 54, now - 53.2, "", "done"))  #: Second {now}: the sliding window has seen {len(recent)} of {limit}: allowed
    else:
        bars.append(("sliding window", now - 54, now - 53.2, "", "bad"))  #: Second {now}: already {len(recent)} in the last 60 seconds: 429, try again in {recent[0] + window - now} s
print(f"10 requests in 10 seconds, limit {limit} per minute")
print("fixed window allows:", allowed["fixed"])
print("sliding window allows:", allowed["sliding"])
