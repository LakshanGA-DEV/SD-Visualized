#@ table results; cols=reader|data|result; at=-1; title=Who can read what?
#@ text wire; title=Data on the way
#$ programs can be updated one by one ; rules for every change
import json
V1 = {"name": None, "score": None}
V2 = {"name": None, "score": None, "language": "en"}
V3 = {"name": None, "points": None, "language": "en"}

def write(version, record):
    return json.dumps(record)

def read(schema, data):
    record, out = json.loads(data), {}
    for field, default in schema.items():
        if field in record:
            out[field] = record[field]
        elif default is not None:
            out[field] = default  #: "{field}" is not in the data. The default "{default}" helps
        else:
            raise KeyError(field)  #: "{field}" is missing and has no default: this reader fails
    return out

data = {"v1": write(1, {"name": "Ana", "score": 9}), "v2": write(2, {"name": "Ben", "score": 7, "language": "ta"}), "v3": write(3, {"name": "Cem", "points": 8, "language": "de"})}
results, wire = [], ""
for reader, schema, version in [("v1", V1, "v1"), ("v2", V2, "v1"), ("v1", V1, "v2"), ("v3", V3, "v3"), ("v2", V2, "v3")]:
    wire = data[version]
    try:
        value = read(schema, wire)
        results.append((f"code {reader}", f"data {version}", str(value)))  #: Code {reader} reads data {version}: works
    except KeyError as missing:
        results.append((f"code {reader}", f"data {version}", f"FAILS: no {missing}"))  #: Code {reader} cannot read data {version}. Renaming a field breaks readers
for row in results:
    print(" | ".join(row))
