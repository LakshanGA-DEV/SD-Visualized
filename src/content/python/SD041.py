#@ system user>cache>database; badge=badge; title=Ask the near place first
#@ map cache; at=key; title=Cache
#@ stat request:key, took ms:took, hits, requests, average ms:round(average, 1)
#$ cache time + miss rate × source time ; memory for the copies
#~ slow=10,20,50,100,200 ; without cache ms:slow, with cache ms:round(average, 1)
slow = 50  #? Database in ms 10..200 by 10
fast = 1
data = {"home": "page H", "trees": "page T", "graphs": "page G", "sql": "page S", "heaps": "page P"}
cache, badge = {}, {}
key, took, hits, requests, total, average = "", 0, 0, 0, 0, 0

for key in ["home", "trees", "home", "graphs", "home", "trees", "sql", "home", "heaps", "trees", "home", "home"]:
    requests += 1
    if key in cache:  #: "{key}" is in the cache: a hit @user>cache+ || "{key}" is not in the cache: a miss @user>cache!
        hits += 1
        took = fast
    else:
        took = fast + slow
        cache[key] = data[key]  #: Fetch "{key}" from the database and keep a copy @cache>database
    total += took
    average = total / requests
    badge = {"cache": f"{hits} hits", "database": f"{requests - hits} reads"}
rate = hits / requests  #: {hits} of {requests} requests were hits. Average {average:.1f} ms instead of {slow} ms
print(f"hit rate {rate:.0%}, average {average:.1f} ms")
for hit_rate in (0.5, 0.9, 0.99):
    print(f"at {hit_rate:.0%}: {fast + (1 - hit_rate) * slow:.1f} ms")
