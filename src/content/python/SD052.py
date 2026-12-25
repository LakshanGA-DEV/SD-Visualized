#@ system app>leader, leader>follower_1, leader>follower_2; badge=badge; down=down; title=Leader and followers
#@ table logs; title=Log on each machine
#@ stat read from follower 1:answer
#$ copies and faster reads ; followers can be behind
lag = 2  #? Follower 1 is behind by … entries 0..3
logs = {"leader": [], "follower_1": [], "follower_2": []}
badge, down, answer = {}, [], ""

def spread():
    global badge
    for name, behind in (("follower_1", lag), ("follower_2", 0)):
        logs[name] = logs["leader"][:max(0, len(logs["leader"]) - behind)]
    badge = {name: f"{len(entries)} entries" for name, entries in logs.items()}

def write(entry):
    logs["leader"].append(entry)
    spread()  #: The leader writes "{entry}" and sends it on. Follower 1 has {len(logs["follower_1"])} of {len(logs["leader"])} entries @app>leader,leader>follower_1,leader>follower_2

def read(name, key):
    value = "nothing"
    for entry in logs[name]:
        k, v = entry.split("=")
        if k == key:
            value = v
    return value

for entry in ["name=Ana", "city=Goa", "name=Anna"]:
    write(entry)
answer = read("follower_1", "name")  #: Read the name from follower 1: "{answer}". {"The change has not arrived yet" if answer != "Anna" else "Up to date"} @app>follower_1
fresh = read("leader", "name")  #: Read from the leader: "{fresh}". Always the newest @app>leader
print("follower 1 says:", answer, " leader says:", fresh)

down = ["leader"]  #: The leader fails! @leader!
best = max(["follower_1", "follower_2"], key=lambda n: len(logs[n]))
lost = len(logs["leader"]) - len(logs[best])  #: Promote the follower with the longest log: {best}. Lost writes: {lost} @{best}+
print("new leader:", best, " lost writes:", lost)
risk = len(logs["leader"]) - len(logs["follower_1"])
print("if only follower 1 were left:", risk, "write(s) would be lost")
