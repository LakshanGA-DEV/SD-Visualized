#@ system leader_role>S1, leader_role>S2, leader_role>S3, leader_role>S4, leader_role>S5; badge=badge; down=down; title=Five servers
#@ table logs; title=Log of each server
#@ stat term, leader, majority needed:3, committed:committed
#$ no two truths ; a round trip to the majority
failures = 2  #? Servers that fail 0..3
names = ["S1", "S2", "S3", "S4", "S5"]
logs = {n: [] for n in names}
down, badge, term, leader, committed = [], {}, 0, None, []

def elect(candidate):
    global term, leader, badge
    term += 1
    votes = [n for n in names if n not in down and len(logs[candidate]) >= len(logs[n])]
    badge = {n: "votes" for n in votes}
    won = len(votes) >= 3  #: Term {term}: {candidate} asks for votes and gets {len(votes)} of 5. {"Majority: it is the leader" if len(votes) >= 3 else "No majority: nobody may lead"}
    leader = candidate if won else None
    badge = {candidate: "LEADER"} if won else {}
    return won

def write(command, reaches):
    global badge
    if leader is None:
        return f"{command}: refused, no leader"  #: Without a leader, "{command}" is refused. Better no answer than a wrong one
    stored = [n for n in names if n not in down and (n == leader or n in reaches)]
    for n in stored:
        logs[n].append(command)
    badge = {n: "stored" for n in stored} | {leader: "LEADER"}
    if len(stored) >= 3:
        committed.append(command)
        return f"{command}: committed on {len(stored)} servers"  #: {len(stored)} of 5 have stored "{command}". That is a majority: committed
    return f"{command}: not committed"

elect("S1")
print(write("x=1", ["S2", "S3", "S4", "S5"]))
print(write("x=2", ["S2", "S3"]))
down = ["S1", "S5", "S4"][:failures]
if down:
    badge = {}  #: These servers fail: {down}. {5 - len(down)} are left
    leader = None if "S1" in down else leader
if leader is None:
    print("S2 is elected:", elect("S2"))
print(write("x=3", ["S1", "S2", "S3", "S4", "S5"]))
print("committed:", committed, " still running:", 5 - len(down), "of 5")
