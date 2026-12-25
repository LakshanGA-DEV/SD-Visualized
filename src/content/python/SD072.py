#@ table layers; cols=instruction|seconds|this time; at=-1; title=Layers of the image
#@ stat build, seconds:seconds, reused layers:reused
#$ the same everywhere ; learning to build images
order = "requirements first"  #? Order in the Dockerfile: "requirements first"|"all at once"
import hashlib
files = {"requirements.txt": "fastapi", "app.py": "version 1"}
cache, layers = {}, []
build, seconds, reused = "", 0, 0
if order == "requirements first":
    dockerfile = [("FROM python:3.13-slim", [], 5), ("COPY requirements.txt", ["requirements.txt"], 1), ("RUN pip install", [], 87), ("COPY . .", ["requirements.txt", "app.py"], 2)]
else:
    dockerfile = [("FROM python:3.13-slim", [], 5), ("COPY . .", ["requirements.txt", "app.py"], 2), ("RUN pip install", [], 87)]

def run_build(name):
    global build, seconds, reused, layers
    build, seconds, reused, layers = name, 0, 0, []
    parent = ""
    for instruction, uses, cost in dockerfile:
        content = parent + instruction + "".join(files[f] for f in uses)
        key = hashlib.sha256(content.encode()).hexdigest()[:10]
        if key in cache:
            reused += 1
            layers.append((instruction, 0, "from the cache"))  #: "{instruction}": nothing before it has changed, so reuse the layer
        else:
            cache[key] = True
            seconds += cost
            layers.append((instruction, cost, "built"))  #: "{instruction}": something is new, so build it in {cost} s. All later layers become new too
        parent = key
    print(f"{name}: {seconds} s, {reused} layers reused")

run_build("first build")
files["app.py"] = "version 2"
run_build("after a change of the code")
files["requirements.txt"] = "fastapi numpy"
run_build("after a new library")
