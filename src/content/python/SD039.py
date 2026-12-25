#@ table rows; title=Table users
#@ table state; cols=step|old code|new code; at=-1; title=Do both program versions work?
#@ array migrations; done=applied; title=Migrations that have run
#$ no downtime ; several small steps
strategy = "expand and contract"  #? Way: "expand and contract"|"all at once"
rows = [{"id": 1, "name": "Ana Rao"}, {"id": 2, "name": "Ben Lee"}, {"id": 3, "name": "Cem Kaya"}]
state, applied = [], 0

def old_code():
    return all("name" in row for row in rows)

def new_code():
    return all(row.get("last") for row in rows)

def check(step):
    state.append((step, "works" if old_code() else "BROKEN", "works" if new_code() else "must wait"))  #: After "{step}": the old program {"works" if old_code() else "is broken"}, the new one {"works" if new_code() else "cannot be used yet"}

if strategy == "all at once":
    migrations = ["001 split name, drop name"]
    rows = [{"id": r["id"], "first": r["name"].split()[0], "last": r["name"].split()[1]} for r in rows]
    applied = 1
    check("001")
else:
    migrations = ["001 add", "002 fill", "003 drop"]
    for row in rows:
        row["first"], row["last"] = None, None
    applied = 1
    check("001 add empty columns")
    for row in rows:
        row["first"], row["last"] = row["name"].split()  #: Fill row {row["id"]}: first "{row["first"]}", last "{row["last"]}"
    applied = 2
    check("002 fill the columns")
    check("switch: deploy new code")
    for row in rows:
        del row["name"]
    applied = 3
    check("003 drop the old column")
    state[-1] = ("003 drop the old column", "no longer runs", "works")
for row in state:
    print(f"{row[0]:<26}old: {row[1]:<16}new: {row[2]}")
