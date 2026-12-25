#@ graph nodes; edges=edges; at=current; bad=affected; directed=1; layout=layers; title=Lineage: where does each model come from?
#@ table registry; cols=version|data|commit|accuracy|stage; title=Model registry
#$ every model can be explained and repeated ; discipline in each run
import hashlib
nodes, edges, registry, affected, current = [], [], [], [], None

def version_of(text):
    return hashlib.sha256(text.encode()).hexdigest()[:4]

def train(rows, commit, accuracy):
    global current
    data = "data " + version_of(rows)
    number = len(registry) + 1
    current = f"model {number}"
    for node in (data, f"code {commit}", current):
        if node not in nodes:
            nodes.append(node)
    edges.extend([(data, current), (f"code {commit}", current)])
    registry.append([number, data[5:], commit, accuracy, "candidate"])  #: Model {number} comes from {data} and code {commit}. Accuracy {accuracy}
    return number

def promote(number):
    for row in registry:
        if row[4] == "production":
            row[4] = "archived"
    registry[number - 1][4] = "production"  #: The label "production" now points to model {number}

promote(train("ana,8;ben,6", "c1", 0.81))
promote(train("ana,8;ben,6;cem,9", "c1", 0.86))
promote(train("ana,8;ben,6;cem,90", "c2", 0.89))
broken = version_of("ana,8;ben,6;cem,90")  #: Someone finds a mistake in the data {broken}: a score of 90 instead of 9
affected = [f"model {row[0]}" for row in registry if row[1] == broken]  #: The lineage shows at once which models are affected: {affected}
current = None
good = [row for row in registry if f"model {row[0]}" not in affected]
promote(max(good, key=lambda row: row[3])[0])
for row in registry:
    print(row)
print("affected by the broken data:", affected)
print("same data, same hash:", version_of("ana,8;ben,6") == registry[0][1])
