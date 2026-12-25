#@ system coordinator>flight, coordinator>hotel, coordinator>car, coordinator>mail; badge=badge; title=Booking a trip
#@ table log; cols=action|result; at=-1; title=Saga log
#$ all or nothing in the end ; others see steps in between
fails = "car"  #? Step that fails: "car"|"hotel"|"nothing"
badge, log, done = {}, [], []

def step(service):
    if service == fails:
        badge[service] = "FULL"
        return False
    badge[service] = "booked"
    return True

def compensate(service):
    badge[service] = "cancelled"
    return "cancelled"

def saga(services):
    for service in services:
        ok = step(service)
        log.append((f"book {service}", "ok" if ok else "failed"))  #: Book {service}: {"ok" if ok else "failed! Now go backwards"} @coordinator>{service}{"" if ok else "!"}
        if not ok:
            for finished in reversed(done):
                log.append((f"cancel {finished}", compensate(finished)))  #: Compensation: cancel {finished} @coordinator>{finished}
            return "trip cancelled, nothing left to pay"
        done.append(service)
    return "trip booked"

result = saga(["flight", "hotel", "car", "mail"])
for row in log:
    print(f"{row[0]:<15}{row[1]}")
print(result)

votes = {"flight": True, "hotel": True, "car": fails == "nothing"}
decision = "commit" if all(votes.values()) else "abort"  #: Two-phase commit would first ask all: {votes}. Decision: {decision}. Nobody books before that
print("two-phase commit decides:", decision)
