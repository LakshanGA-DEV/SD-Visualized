#@ table checks; cols=user|wants to|bits|result; at=-1; title=Who may do what?
#@ hbar memory; max=limit; title=Memory in MB (full bar = limit)
#@ stat permissions:oct(mode)[2:], process:status
#$ many programs share one machine safely ; rules to know
mode = 0o640
owner, group = "app", "web"
members = {"app": ["app"], "nginx": ["web"], "guest": []}
checks, memory, status = [], {}, "running"

def allowed(user, action):
    need = {"read": 4, "write": 2, "execute": 1}[action]
    if user == owner:
        bits, who = mode >> 6 & 7, "owner"
    elif group in members[user]:
        bits, who = mode >> 3 & 7, "group"
    else:
        bits, who = mode & 7, "others"
    checks.append((user, action, f"{who}: {bits}", "yes" if bits & need else "no"))  #: {user} counts as "{who}" with {bits}. To {action}, {need} must be in it: {"yes" if bits & need else "no"}
    return bool(bits & need)

for user in members:
    for action in ("read", "write"):
        print(user, action, allowed(user, action))

limit = 512  #? Memory limit in MB 256..2048 by 128
model = 700  #? Size of the model in MB 100..1500 by 100
used = 0
for part, size in [("Python", 60), ("libraries", 150), ("model", model)]:
    memory[part] = size
    used += size  #: Load {part}: {used} of {limit} MB used
    if used > limit:
        status = f"killed, exit code {128 + 9}"  #: More than the limit! The kernel ends the process with signal 9
        break
if status == "running":
    status = "asked to stop"  #: SIGTERM arrives: take no new requests, finish the running ones
    status = "exit code 0"
print("process:", status, f"({used} of {limit} MB)")
