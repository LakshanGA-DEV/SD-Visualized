#@ system client>gateway>users, gateway>courses, gateway>model; badge=badge; title=One entrance
#@ table log; cols=request|token|answer; at=-1; title=Log of the gateway
#$ shared duties are solved once ; one more hop
ROUTES = {"/users": "users", "/courses": "courses", "/ask": "model"}
TOKENS = {"t-ana": "Ana", "t-ben": "Ben"}
limit = 3  #? Requests per user 1..6
used, log, badge = {}, [], {}

def gateway(path, token):
    user = TOKENS.get(token)
    if user is None:  #: No valid token: stop here with 401 @client>gateway! || The token belongs to {user} @client>gateway
        return 401, "who are you?"
    used[user] = used.get(user, 0) + 1
    badge[user] = used[user]
    if used[user] > limit:  #: {user} has used {used[user]} of {limit} requests: 429 @client>gateway! || {user} has used {used[user]} of {limit} requests @client>gateway
        return 429, "too many requests"
    for prefix, service in ROUTES.items():
        if path.startswith(prefix):
            badge[service] = path
            return 200, f"answer from {service}"  #: {path} belongs to the service "{service}" @gateway>{service}
    return 404, "no such path"  #: No service is responsible for {path} @client>gateway!

for path, token in [("/users/7", "t-ana"), ("/courses", "t-ana"), ("/users/7", None), ("/shop", "t-ana"), ("/ask", "t-ana"), ("/ask", "t-ben")]:
    status, answer = gateway(path, token)
    log.append((path, token or "-", f"{status} {answer}"))
for row in log:
    print(f"{row[0]:<10}{row[1]:<7}{row[2]}")
