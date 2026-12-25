#@ stat balance, paid out:paid
#@ table steps; cols=who|does|sees; at=-1; title=Steps in time
#@ graph ["Ana", "Ben", "lock 1", "lock 2"]; edges=waits; directed=1; title=Lock → holder, person → lock they wait for
#$ correct results ; others must wait
use_lock = False  #? Protect with a lock: False|True
same_order = False  #? Take locks in the same order: False|True
balance, paid, steps, waits = 100, 0, [], []

def withdraw(who, amount):
    global balance, paid
    while use_lock and holder[0] not in (None, who):
        yield "waits for the lock"
    holder[0] = who
    seen = balance
    yield f"reads {seen}"
    if seen >= amount:
        balance = seen - amount
        paid += amount
        yield f"writes {balance}, takes {amount}"
    else:
        yield "refused: not enough"
    holder[0] = None

holder = [None]
people = {"Ana": withdraw("Ana", 80), "Ben": withdraw("Ben", 80)}
while people:
    for who in list(people):
        action = next(people[who], None)
        if action is None:
            del people[who]
        else:
            steps.append((who, action, balance))  #: {who} {action}. Balance: {balance}
print("balance", balance, "paid out", paid, "->", "correct" if balance + paid == 100 else "WRONG")

owner, plan = {}, {"Ana": ["lock 1", "lock 2"], "Ben": ["lock 1", "lock 2"] if same_order else ["lock 2", "lock 1"]}
for turn in range(6):
    for who in list(plan):
        if not plan[who]:
            for lock in [l for l in owner if owner[l] == who]:
                del owner[lock]
            waits = [(l, o) for l, o in owner.items()]
            del plan[who]  #: {who} has finished and gives both locks back
        elif owner.get(plan[who][0]) is None:
            owner[plan[who][0]] = who
            waits = [(l, o) for l, o in owner.items()]
            plan[who].pop(0)  #: {who} now holds {[l for l in owner if owner[l] == who]}
        else:
            if (who, plan[who][0]) not in waits:
                waits.append((who, plan[who][0]))  #: {who} waits for {plan[who][0]}, held by {owner[plan[who][0]]}
print("deadlock:", "nobody can continue" if plan else "none, both finished")
