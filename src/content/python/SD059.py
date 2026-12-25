#@ seq wire; actors=client|server; title=Requests and answers
#@ map seen; title=Stored results by key
#@ stat with key:use_key, money taken:taken, orders:len(orders)
#$ repeating is safe ; a table of keys
use_key = True  #? Send an idempotency key: True|False
seen, orders, wire = {}, [], []
taken = 0

def pay(amount, key):
    global taken
    if key is not None and key in seen:  #: The server knows the key {key}: return the stored answer and do nothing || {"The key " + str(key) + " is new" if key else "No key. The server cannot know whether this is a repeat"}
        return seen[key] + " (stored)"
    taken += amount
    orders.append(amount)
    result = f"order {len(orders)}, paid {amount}"
    if key is not None:
        seen[key] = result  #: Do the work and store the result under {key}, in one transaction
    return result

def client(amount, key, lost_answers):
    for attempt in range(1, 4):
        wire.append(("client", "server", f"pay {amount}" + (f" [{key}]" if key else "")))  #: Attempt {attempt}: pay {amount}
        answer = pay(amount, key)
        if attempt <= lost_answers:
            wire.append(("server", "client", "answer lost", "bad"))  #: The answer gets lost. The client will try again
            continue
        wire.append(("server", "client", answer, "done"))  #: The answer arrives: {answer}
        return answer

print(client(50, "k1" if use_key else None, lost_answers=2))
print(client(50, "k2" if use_key else None, lost_answers=0))
print("the customer wanted to pay 2 x 50 = 100, taken:", taken)
