#@ system you>resolver>root, resolver>com_server, resolver>example_server; badge=badge; title=Who answers the question
#@ map cache; title=Cache of the resolver
#@ stat second:now, answer, lookups
#$ names instead of numbers ; changes arrive late
#~ ttl=10,30,60,120,240 ; lookups:total, wrong answers after the move:stale
ttl = 60  #? TTL in seconds 10..240 by 10
zone = {"study.example.com": "203.0.113.7"}
cache, badge = {}, {}
now, lookups, total, stale, answer = 0, 0, 0, 0, ""

def resolve(name):
    global lookups, total
    lookups = 0
    if name in cache and cache[name][1] > now:  #: Still in the cache until second {cache[name][1]}: answer at once @you>resolver+ || Not in the cache, or too old: ask from the top @you>resolver
        return cache[name][0]
    lookups += 1  #: The root server does not know the address, but it knows who is responsible for .com @resolver>root
    lookups += 1  #: The .com server knows who is responsible for example.com @resolver>com_server
    lookups += 1  #: The server of example.com knows the address: {zone[name]} @resolver>example_server
    total += lookups
    cache[name] = (zone[name], now + ttl)
    return zone[name]

for now in [0, 10, 40, 70, 130, 190]:
    if now == 40:
        zone["study.example.com"] = "198.51.100.9"  #: Second 40: the service moves to a new address @example_server
    answer = resolve("study.example.com")
    stale += answer != zone["study.example.com"]  #: Second {now}: you get {answer}. {"Old address!" if answer != zone["study.example.com"] else "Correct"}
    print(f"second {now:>3}: {answer:<14}{lookups} lookups{'  (old)' if answer != zone['study.example.com'] else ''}")
