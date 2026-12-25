#@ table rows; cols=tenant|document; mark=shown; at=shown; title=Shared table
#@ table findings; cols=file|line|found; title=Secret scan
#@ stat query, rows returned:len(shown), foreign rows:foreign
#$ keys and customers stay separated ; discipline everywhere
files = {"app.py": ["import os", "key = os.environ['API_KEY']"], "old.py": ["key = 'sk-EXAMPLE'", "call(key)"], "README.md": ["Set API_KEY first"], "test.py": ["key = 'dummy'"]}
findings, shown, foreign, query = [], [], 0, ""
for name, lines in files.items():
    for number, line in enumerate(lines, 1):
        if "sk-" in line or "AKIA" in line:
            findings.append((name, number, line[:14] + "…"))  #: {name}, line {number}: this looks like a real key. Revoke it and move it into the environment
rows = [("school A", "grades 1a"), ("school B", "grades 7c"), ("school A", "plan"), ("school B", "budget"), ("school A", "notes")]

def careless():
    return list(range(len(rows)))

def from_request(tenant):
    return [i for i, row in enumerate(rows) if row[0] == tenant]

class Store:
    def __init__(self, user):
        self.tenant = user["tenant"]
    def all(self):
        return [i for i, row in enumerate(rows) if row[0] == self.tenant]

user = {"name": "Ana", "tenant": "school A"}  #: Ana logs in. The server knows from her login: she belongs to {user["tenant"]}
for query, action in [("forgotten filter", careless), ("tenant from the address", lambda: from_request("school B")), ("tenant from the login", Store(user).all)]:
    shown = action()
    foreign = sum(rows[i][0] != user["tenant"] for i in shown)  #: "{query}": Ana of school A sees {len(shown)} rows, {foreign} of them belong to another school
    print(f"{query:<25}{len(shown)} rows, {foreign} foreign")
other = Store({"name": "Ben", "tenant": "school B"}).all()  #: The same code for Ben of school B returns {len(other)} other rows. The filter lives in one place
print("keys found in the code:", findings)
