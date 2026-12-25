#@ bars wave[:max(12, 1 + max(i for i, n in enumerate(wave) if n))]; at=now:slot; title=Requests per 50 ms at the server
#@ stat attempt, clients still waiting:len(waiting), highest peak after the failure:peak
#$ short problems disappear ; more load when it is misused
import random
random.seed(3)
jitter = True  #? Jitter: True|False
clients = 20  #? Clients 5..60 by 5
capacity = 6
base = 100
wave = [0] * 40
slot, attempt, peak = 0, 0, 0
wave[0] = clients
waiting = list(range(clients))  #: The server hiccups. All {clients} requests fail at the same moment

for attempt in range(1, 5):
    pause = base * 2 ** (attempt - 1)
    arrivals = {}
    for client in waiting:
        wait = random.uniform(0, 2 * pause) if jitter else pause
        when = min(39, int((base * (2 ** (attempt - 1) - 1) + wait) // 50) + 1)
        arrivals.setdefault(when, []).append(client)
    still = []  #: Attempt {attempt}: each client waits {"a random time up to " + str(2 * pause) if jitter else "exactly " + str(pause)} ms
    for slot in sorted(arrivals):
        group = arrivals[slot]
        wave[slot] += len(group)
        peak = max(peak, wave[slot])
        still += group[capacity:]  #: {len(group)} request(s) arrive around {slot * 50} ms. The server can take {capacity}, {max(0, len(group) - capacity)} fail
    waiting = still
    if not waiting:
        break
print("jitter:", jitter, " highest peak:", peak, " attempts:", attempt, " not served:", len(waiting))
print("three levels with 3 tries each:", 3 ** 3, "calls from one request")
