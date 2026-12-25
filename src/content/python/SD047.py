#@ system Ana>balancer>A, balancer>B, A>store, B>store; badge=badge; title=Which server knows Ana?
#@ table log; cols=request|server|answer; at=-1; title=Requests
#$ any instance can answer ; a shared store or a signature check
import hashlib, hmac
where = "server memory"  #? The session is kept in: "server memory"|"shared store"|"signed token"
SECRET = b"only the servers know this"
memory, store, badge, log = {"A": {}, "B": {}}, {}, {}, []

def sign(text):
    return hmac.new(SECRET, text.encode(), hashlib.sha256).hexdigest()[:10]

def login(server, user):
    if where == "signed token":
        token = f"{user}.{sign(user)}"  #: {server} gives Ana a signed token and keeps nothing @Ana>balancer>{server}
        return token
    place = memory[server] if where == "server memory" else store
    place["s1"] = user
    badge[server if where == "server memory" else "store"] = "s1 = Ana"  #: The session is saved in: {where} @Ana>balancer>{server}
    return "s1"

def request(server, cookie):
    if where == "signed token":
        user, signature = cookie.split(".")
        ok = hmac.compare_digest(sign(user), signature)  #: {server} computes the signature again. It fits: {_} @Ana>balancer>{server}
        return f"hello {user}" if ok else "refused: wrong signature"
    place = memory[server] if where == "server memory" else store
    user = place.get(cookie)  #: {server} looks for the session in: {where}. Found: {user} @Ana>balancer>{server}
    return f"hello {user}" if user else "please log in"

cookie = login("A", "Ana")
log.append(("login", "A", cookie))
for server in ["A", "B", "A"]:
    log.append(("page", server, request(server, cookie)))
memory["A"] = {}
badge.pop("A", None)  #: Server A is restarted. Its memory is empty @A!
log.append(("page after restart", "A", request("A", cookie)))
for row in log:
    print(f"{row[0]:<20}{row[1]}  {row[2]}")
if where == "signed token":
    print("changed token:", request("B", cookie.replace("Ana", "Eve")))
