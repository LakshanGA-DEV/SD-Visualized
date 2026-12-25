#@ system courses>topic>certificate, topic>mail, topic>statistics; badge=badge; down=down; title=One event, many readers
#@ map waiting; title=Events not yet processed, per subscriber
#@ stat events published:published, direct calls the publisher must know:0
#$ independent parts ; the whole flow is harder to see
subscribers, waiting, badge, down = {}, {}, {}, []
published = 0

def subscribe(name, react):
    subscribers[name] = react
    waiting[name] = []  #: "{name}" subscribes to the topic. The publisher is not told

def publish(event):
    global published
    published += 1
    for name in subscribers:
        waiting[name].append(event["type"])  #: The topic gives "{name}" its own copy of {event["type"]} @courses>topic>{name}

def deliver():
    for name, react in subscribers.items():
        while waiting[name] and name not in down:
            event = waiting[name].pop(0)
            badge[name] = react(event)  #: {name} reacts: {badge[name]} @topic>{name}+

subscribe("certificate", lambda e: "PDF created")
subscribe("mail", lambda e: "mail sent")
subscribe("statistics", lambda e: "counted")
down = ["mail"]  #: The mail service is down @mail!
publish({"type": "course.completed", "user": "Ana", "course": "ML"})
deliver()
print("while mail is down:", badge)
down = []
deliver()
print("after the repair:  ", badge)
subscribe("tips", lambda e: "next course suggested")
publish({"type": "course.completed", "user": "Ben", "course": "SQL"})
deliver()
print("subscribers:", len(subscribers), " changes in the publisher: 0")
