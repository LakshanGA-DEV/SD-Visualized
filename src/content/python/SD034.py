#@ map accounts; title=Accounts
#@ table log; cols=transaction|entry|old|new; at=-1; title=Write-ahead log
#@ stat total:accounts["Ana"] + accounts["Ben"], state
#$ all or nothing ; short waits for others
crash_before_commit = True  #? Crash before COMMIT: True|False
accounts, log, state = {"Ana": 100, "Ben": 50}, [], "running"

class Crash(Exception):
    pass

def write(tx, name, value):
    log.append((tx, name, accounts[name], value))  #: Transaction {tx}: first write into the log: {name} {accounts[name]} → {value}
    accounts[name] = value  #: Then change the data: {name} has {value}

def transfer(tx, source, target, amount, crash):
    write(tx, source, accounts[source] - amount)
    if accounts[source] < 0:  #: Rule broken: {source} would have {accounts[source]}. Roll back || Rule check: {source} still has {accounts[source]}, fine
        accounts[source] = log[-1][2]
        log.append((tx, "ROLLBACK", "", ""))
        return "rolled back"
    if crash:
        raise Crash  #: The power fails! {source} has lost {amount}, but {target} has not received it
    write(tx, target, accounts[target] + amount)
    log.append((tx, "COMMIT", "", ""))  #: COMMIT is in the log. From now on the transfer is permanent
    return "committed"

def recover():
    finished = {row[0] for row in log if row[1] in ("COMMIT", "ROLLBACK")}
    for tx, name, old, new in reversed(log):
        if tx not in finished and name in accounts:
            accounts[name] = old  #: Recovery: transaction {tx} has no COMMIT, so {name} gets the old value {old} back

print("1:", transfer(1, "Ana", "Ben", 20, False), accounts)
print("2:", transfer(2, "Ana", "Ben", 500, False), accounts)
try:
    print("3:", transfer(3, "Ana", "Ben", 50, crash_before_commit), accounts)
except Crash:
    state = "crashed"
    print("3: crash", accounts)
    recover()
    state = "recovered"
    print("after the restart", accounts)
print("total money:", sum(accounts.values()))
