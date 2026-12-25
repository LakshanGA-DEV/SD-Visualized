#@ seq wire; actors=client|server; title=What really happened
#@ table view; cols=payment|client sees|on the server; at=-1; title=Two points of view
#@ stat money taken on the server:taken, client believes:believed
#$ many machines, more power ; unknown results
wire, view = [], []
taken = believed = 0

def server_pay(amount):
    global taken
    taken += amount
    return "ok"

def pay(number, amount, trouble):
    global believed
    lost = trouble == "request lost"
    wire.append(("client", "server", f"pay {amount}" + (" (lost)" if lost else ""), "bad" if lost else "a"))  #: Payment {number}: the client sends "pay {amount}"
    if lost or trouble == "server down":
        view.append((number, "timeout", "nothing done"))  #: No answer. The client waits until its timeout. ({trouble})
        return
    server_pay(amount)  #: The server does the work. Taken so far: {taken}
    if trouble == "answer lost":
        wire.append(("server", "client", "ok (lost)", "bad"))
        view.append((number, "timeout", f"{amount} taken!"))  #: The answer gets lost. The client sees the same silence, but the money is gone
        return
    wire.append(("server", "client", "ok", "done"))
    believed += amount
    view.append((number, "ok", f"{amount} taken"))  #: The answer arrives. Both sides know the same

for number, trouble in enumerate(["none", "request lost", "answer lost", "server down"], 1):
    pay(number, 10, trouble)
for row in view:
    print(row)
print("taken:", taken, " the client believes:", believed)
