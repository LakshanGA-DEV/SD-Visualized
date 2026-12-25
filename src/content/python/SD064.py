#@ system queue>worker>done, worker>dead_letters; badge=badge; title=Set the bad one aside
#@ queue queue; title=Queue
#@ table dead; cols=job|attempts|reason; title=Dead-letter queue
#@ table log; cols=job|attempt|result; at=-1; title=Log
#$ the rest goes on ; someone must look at the DLQ
from collections import deque
max_attempts = 3  #? Attempts before setting aside 1..5
queue = deque(["job 1", "job 2", "job 3", "job 4", "job 5"])
attempts, dead, finished, log, badge = {}, [], [], [], {}
fixed = False

def process(job):
    if job == "job 3" and not fixed:
        raise ValueError("cannot read the PDF")
    if job == "job 2" and attempts[job] == 1:
        raise TimeoutError("model did not answer")
    return "ok"

def run():
    while queue:
        job = queue.popleft()
        attempts[job] = attempts.get(job, 0) + 1
        try:
            process(job)
            finished.append(job)
            log.append((job, attempts[job], "done"))
            badge["done"] = len(finished)  #: {job}: done on attempt {attempts[job]} @queue>worker>done
        except (ValueError, TimeoutError) as error:
            log.append((job, attempts[job], str(error)))
            if attempts[job] >= max_attempts:
                dead.append((job, attempts[job], str(error)))
                badge["dead_letters"] = len(dead)  #: {job} failed {attempts[job]} times ("{error}"). Set it aside and go on @worker>dead_letters!
            else:
                queue.append(job)  #: {job} failed ("{error}"). Attempt {attempts[job]} of {max_attempts}: put it at the end @queue>worker!

run()
print("done:", finished)
print("set aside:", dead)
fixed = True  #: A person reads the reason and repairs the PDF reader
while dead:
    job, count, reason = dead.pop()
    attempts[job] = 0
    queue.append(job)
    badge["dead_letters"] = len(dead)  #: Put {job} back into the queue @dead_letters>queue
run()
print("after the repair:", finished)
