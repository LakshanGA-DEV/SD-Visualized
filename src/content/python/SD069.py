#@ graph list(steps); edges=[(b, s) for s in steps for b in steps[s]]; at=current; visited=[s for s in state if state[s] == "done"]; bad=[s for s in state if state[s] == "failed"]; directed=1; layout=layers; title=Steps (green = done and saved)
#@ table log; cols=run|step|result; at=-1; title=Log
#@ map state; title=Saved state
#$ go on where it stopped ; states must be saved
steps = {"read": [], "split": ["read"], "embed": ["split"], "summary": ["split"], "store": ["embed", "summary"]}
state = {s: "waiting" for s in steps}
log, runs, current, run_number = [], 0, None, 1
embed_ok_after = 1  #? "embed" fails … times 0..3

class Crash(Exception):
    pass

def ready():
    return [s for s in steps if state[s] in ("waiting", "failed") and all(state[b] == "done" for b in steps[s])]

def run(crash_at=None):
    global runs, current, attempts
    while ready():
        current = ready()[0]  #: All steps before "{current}" are done, so it can start
        runs += 1
        state[current] = "running"
        if current == crash_at:
            log.append((run_number, current, "CRASH"))
            raise Crash  #: The whole program crashes while "{current}" is running
        if current == "embed" and attempts < embed_ok_after:
            attempts += 1
            state[current] = "failed"
            log.append((run_number, current, "failed"))  #: "embed" fails. Only this step is tried again
            continue
        state[current] = "done"
        log.append((run_number, current, "done"))  #: "{current}" is done. Save this state

attempts = 0
try:
    run(crash_at="summary")
except Crash:
    run_number = 2
    for s in state:
        if state[s] == "running":
            state[s] = "waiting"  #: Restart: "{s}" was running, so it must run again. The finished steps stay finished
run()
current = None
for row in log:
    print(f"run {row[0]}: {row[1]:<9}{row[2]}")
print("steps started:", runs, " final state:", set(state.values()) == {"done"})
