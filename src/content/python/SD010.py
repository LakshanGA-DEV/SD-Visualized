#@ table view; cols=no|title|status|replaced by; at=current; title=Decision log
#@ text page; title=The record
#$ everybody can see the reasons ; half an hour per decision
log = []
view, page, current = [], "", None

def record(title, context, options, decision, price, replaces=None):
    global page, current, view
    number = len(log) + 1
    log.append({"no": number, "title": title, "status": "accepted", "by": ""})
    if replaces:  #: ADR-{number} replaces ADR-{replaces}. The old one stays readable || ADR-{number}: context "{context}", options "{options}"
        log[replaces - 1].update(status="replaced", by=f"ADR-{number}")
    page = f"ADR-{number}: {title}\nContext: {context}\nOptions: {options}\nDecision: {decision}\nConsequences: {price}"
    view = [(d["no"], d["title"], d["status"], d["by"]) for d in log]
    current = number - 1  #: ADR-{number} is written: {title}
    return number

record("Store data in SQLite", "one server, 50 users", "SQLite, PostgreSQL", "SQLite: nothing to operate", "only one server can write")
record("Use a hosted model", "no GPU, small team", "own model, hosted model", "hosted: works today", "cost per call, data leaves our server")
record("Move to PostgreSQL", "three servers, 5,000 users", "stay, PostgreSQL", "PostgreSQL: many writers", "backups and updates are our job", replaces=1)
active = [d["title"] for d in log if d["status"] == "accepted"]
print("decisions:", len(log), " still valid:", active)
print(page)
