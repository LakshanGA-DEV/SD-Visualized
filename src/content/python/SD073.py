#@ buckets nodes; at=node; title=Machines (4 CPUs each)
#@ hbar used; max=4; title=CPUs in use
#@ array pending; title=Waiting for a place
#@ stat wanted, running
#$ repairs itself ; much to learn and to operate
api_copies = 4  #? Copies of the API 1..8
wanted = {"api": api_copies, "model": 2}
cpus = {"api": 1, "model": 2}
nodes, used = [[], [], []], {"machine 0": 0, "machine 1": 0, "machine 2": 0}
alive, pending, node = [True, True, True], [], None
running = {"api": 0, "model": 0}

def count():
    for app in running:
        running[app] = sum(n.count(app) for n in nodes)

def reconcile():
    global node, pending
    pending = []
    for app in sorted(wanted, key=lambda a: -cpus[a]):
        for _ in range(wanted[app] - running[app]):
            free = [(4 - used[f"machine {i}"], -i) for i in range(3) if alive[i] and 4 - used[f"machine {i}"] >= cpus[app]]
            if not free:
                pending.append(app)  #: No machine has {cpus[app]} free CPU(s) for "{app}". It must wait
                continue
            node = -max(free)[1]
            nodes[node].append(app)
            used[f"machine {node}"] += cpus[app]
            count()  #: Wanted {wanted[app]} × {app}, so start one on machine {node}, which has the most space
    node = None

reconcile()
print("running:", running, "on", [len(n) for n in nodes])
alive[2] = False
lost = nodes[2]
nodes[2], used["machine 2"] = [], 0
count()  #: Machine 2 dies and takes {lost} with it. Actual state: {running}, wanted: {wanted}
reconcile()
print("after the failure:", running, "waiting:", pending)
print("free CPUs:", sum(4 - used[f"machine {i}"] for i in range(3) if alive[i]))
