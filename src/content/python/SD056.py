#@ system Ana>left, Ben>right, left>right; badge=badge; title=Two parts of one database
#@ table log; cols=time|request|answer; at=-1; title=Requests
#@ stat choice, network:network, paid out:paid
#$ one truth (CP) or always an answer (AP) ; not both during a partition
choice = "AP"  #? During the partition: "AP"|"CP"
balance = {"left": 100, "right": 100}
badge, log, paid, network = dict(balance), [], 0, "ok"

def withdraw(time, who, side, amount):
    global paid, badge
    other = "right" if side == "left" else "left"
    if network == "broken" and choice == "CP" and side == "right":
        log.append((time, f"{who}: {amount}", "refused: cannot check"))  #: CP: the right part has no majority. It refuses, so the balance stays correct @{who}>{side}!
        return
    if balance[side] < amount:
        log.append((time, f"{who}: {amount}", f"refused: only {balance[side]}"))  #: The balance on the {side} is {balance[side]}, not enough @{who}>{side}!
        return
    balance[side] -= amount
    paid += amount
    if network == "ok":
        balance[other] = balance[side]
    badge = dict(balance)
    log.append((time, f"{who}: {amount}", "paid"))  #: The {side} part pays {amount}. {"The other part learns it at once" if network == "ok" else "The other part does not know about it"} @{who}>{side}

withdraw(1, "Ana", "left", 10)
network = "broken"  #: The line between the two parts breaks @left>right!
withdraw(2, "Ana", "left", 80)
withdraw(3, "Ben", "right", 80)
network = "ok"
true_balance = 100 - paid
balance = {"left": true_balance, "right": true_balance}
badge = dict(balance)  #: The line works again. Both parts merge what they have paid: {100 - paid} @left>right
withdraw(4, "Ben", "right", 80)
for row in log:
    print(row)
print(f"{choice}: paid out {paid}, balance {true_balance}", "-> below zero, must be sorted out" if true_balance < 0 else "-> correct")
