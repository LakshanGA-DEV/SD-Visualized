#@ system users>API>queue>worker_1, queue>worker_2; badge=badge; title=Accept now, work later
#@ queue queue; title=Waiting jobs
#@ lanes bars; title=Work; unit=s
#$ short answers, peaks are absorbed ; the result comes later
#~ workers=1,2,3,4 ; all done after s:round(finish, 1)
from collections import deque
workers = 2  #? Workers 1..4
work = 2.0
arrivals = [0.0, 0.2, 0.4, 0.5, 0.7, 0.9]
queue, bars, badge = deque(), [], {}
free = [0.0] * workers
finish = 0

for number, time in enumerate(arrivals, 1):
    queue.append(f"job {number}")
    badge["queue"] = f"{len(queue)} waiting"  #: Second {time}: the API stores job {number} in the queue and answers "accepted" after 50 ms @users>API>queue
number = 0
while queue:
    w = free.index(min(free))
    job = queue.popleft()
    start = max(free[w], arrivals[number])
    number += 1
    free[w] = start + work
    finish = max(finish, free[w])
    badge = {"queue": f"{len(queue)} waiting", f"worker_{w + 1}": job}
    bars.append((f"worker {w + 1}", start, free[w], job, "done"))  #: Worker {w + 1} takes {job} at second {start} and is done at {free[w]} @queue>worker_{w + 1}
direct = sum(work for _ in arrivals)
print(f"with a queue: every user waits 0.05 s, all jobs done after {finish:.1f} s")
print(f"without a queue: the last user waits about {direct - arrivals[-1]:.1f} s")
