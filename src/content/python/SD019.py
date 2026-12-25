#@ table log; cols=request|status|body; at=-1; title=HTTP log
#@ map notes; title=Resources on the server
#$ every tool understands it ; not every action is a noun
def handle(method, path, body=None):
    global next_id
    parts = path.strip("/").split("/")
    if len(parts) == 1:
        if method == "POST":
            next_id += 1
            notes[next_id] = body
            return 201, {"id": next_id}
        return 200, dict(notes)
    number = int(parts[1])
    if method == "PUT":
        created = number not in notes
        notes[number] = body
        return (201 if created else 200), {"id": number}
    if number not in notes:
        return 404, {"error": "no such note"}
    if method == "DELETE":
        del notes[number]
        return 204, None
    return 200, notes[number]

notes, log, next_id = {}, [], 0
requests = [("POST", "/notes", "buy milk"), ("POST", "/notes", "buy milk"), ("GET", "/notes/1", None), ("PUT", "/notes/1", "buy tea"), ("PUT", "/notes/1", "buy tea"), ("DELETE", "/notes/2", None), ("DELETE", "/notes/2", None), ("GET", "/notes/2", None)]
for method, path, body in requests:
    status, answer = handle(method, path, body)
    log.append((f"{method} {path}", status, answer))  #: {method} {path} → {status}. {len(notes)} note(s) exist now
for row in log:
    print(f"{row[0]:<18}{row[1]}  {row[2]}")
