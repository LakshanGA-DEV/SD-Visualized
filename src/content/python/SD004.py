#@ graph list(allowed); edges=[(a, b) for a in allowed for b in allowed[a]]; at=job["state"]; path=job["history"][-2:]; directed=1; pos=pos; title=Allowed states of an upload job
#@ table log; cols=wanted|result; at=-1; title=Requests to change the state
#$ wrong states cannot happen ; some planning
allowed = {"queued": ["processing"], "processing": ["done", "failed"], "failed": ["queued"], "done": []}
pos = {"queued": (0, 1), "processing": (1, 1), "done": (2, 0), "failed": (2, 2)}

def move(job, new_state):
    if new_state not in allowed[job["state"]]:  #: {job["state"]} → {new_state} is not allowed: refuse it || {job["state"]} → {new_state} is allowed
        raise ValueError(f"{job['state']} -> {new_state} is not allowed")
    job["state"] = new_state
    job["history"].append(new_state)  #: The job is now {new_state}

job, log = {"id": 7, "state": "queued", "history": ["queued"]}, []
for wanted in ["done", "processing", "failed", "queued", "processing", "done", "queued"]:
    try:
        move(job, wanted)
        log.append((wanted, "ok"))
    except ValueError as error:
        log.append((wanted, str(error)))
for row in log:
    print(f"{row[0]:>10}  {row[1]}")
print("history:", " > ".join(job["history"]))
