#@ system app>database>relay>broker>mail; badge=badge; title=Save and tell
#@ table orders; cols=order; title=Table orders
#@ table outbox; cols=event|sent; title=Table outbox
#@ text events; title=Events in the broker
#$ data and events stay together ; a little later, sometimes twice
use_outbox = True  #? Use an outbox: True|False
orders, outbox, events, badge = [], [], [], {}

class Crash(Exception):
    pass

def save(order, crash):
    if use_outbox:
        orders.append(order)
        outbox.append([f"{order}.created", "no"])
        badge["database"] = f"{len(orders)} orders"  #: One transaction: save {order} and the note "{order}.created" @app>database
        if crash:
            raise Crash  #: The program crashes. But the note is safe in the database @app!
        return
    orders.append(order)
    badge["database"] = f"{len(orders)} orders"  #: Save {order} @app>database
    if crash:
        raise Crash  #: The program crashes before it could send the event. Nobody will ever know @app!
    events.append(f"{order}.created")  #: Send the event directly to the broker @app>broker

def relay(crash_after_first=False):
    for row in outbox:
        if row[1] == "no":
            events.append(row[0])
            badge["broker"] = f"{len(events)} events"  #: The relay finds the open note "{row[0]}" and sends it @database>relay>broker
            if crash_after_first:
                return  #: The relay crashes before it can mark the note. It will send it again @relay!
            row[1] = "yes"  #: Mark it as sent @relay>database

for number, crash in [(1, False), (2, True), (3, False)]:
    try:
        save(f"order{number}", crash)
    except Crash:
        pass
relay(crash_after_first=True)
relay()
unique = list(dict.fromkeys(events))  #: The mail service removes duplicates by the event id: {len(events)} events, {len(unique)} different ones @broker>mail
print("orders:", len(orders), " events sent:", len(events), " different events:", len(unique))
print("missing events:", [o for o in orders if f"{o}.created" not in events])
