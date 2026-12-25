#@ table row; cols=stock|version; title=The row in the database
#@ table history; cols=who|does|result; at=-1; title=Steps in time
#@ stat method, sold:sold, stock should be:10 - sold
#$ correct results without waiting ; some work is repeated
method = "nothing"  #? Protection: "nothing"|"version check"|"lock first"
row, history, sold = [[10, 1]], [], 0

def sell(who, amount):
    global sold
    while True:
        if method == "lock first":
            while lock["by"] not in (None, who):
                yield "wait", "row is locked"
            lock["by"] = who
        stock, version = row[0]
        yield "read", f"stock {stock}, version {version}"
        if method == "version check" and row[0][1] != version:
            yield "write refused", "version changed, try again"
            continue
        row[0] = [stock - amount, version + 1]
        sold += amount
        lock["by"] = None
        yield f"write {stock - amount}", f"sold {amount}"
        return

lock = {"by": None}
running = {"Ana": sell("Ana", 3), "Ben": sell("Ben", 2)}
while running:
    for who in list(running):
        step = next(running[who], None)
        if step is None:
            del running[who]
        else:
            history.append((who, step[0], step[1]))  #: {who}: {step[0]} ({step[1]})
right = row[0][0] == 10 - sold  #: The database says {row[0][0]}, but 10 - {sold} = {10 - sold}. {"Correct" if row[0][0] == 10 - sold else "One sale has disappeared"}
print(f"{method}: stock {row[0][0]}, sold {sold}, expected {10 - sold}")
print("correct" if right else "LOST UPDATE: one sale disappeared")
