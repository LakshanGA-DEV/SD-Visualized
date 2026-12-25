#@ table view; cols=key|value|expires at|last used; at=-1; title=Cache (longest unused first)
#@ stat second:now, hits, misses, old answers:stale
#$ fresh enough and small enough ; some misses
#~ ttl=5,10,20,30,40,60 ; misses, old answers:stale
from collections import OrderedDict
ttl = 20  #? TTL in seconds 5..60 by 5
capacity = 3
delete_on_change = False  #? Delete the entry when the data changes: False|True
source = {"A": 1, "B": 1, "C": 1, "D": 1}
cache, view = OrderedDict(), []
now = hits = misses = stale = 0

def refresh():
    global view
    view = [(k, v[0], v[1], v[2]) for k, v in cache.items()]

def get(key):
    global hits, misses, stale
    if key in cache and cache[key][1] > now:
        hits += 1
        value, expires, used = cache[key]
        cache[key] = (value, expires, now)
        cache.move_to_end(key)
        stale += value != source[key]
        refresh()  #: Second {now}: {key} is a hit. {"But the value is old!" if value != source[key] else "The value is right"}
        return value
    reason = "expired" if key in cache else "missing"
    misses += 1
    cache.pop(key, None)
    if len(cache) >= capacity:
        gone, entry = cache.popitem(last=False)
        refresh()  #: The cache is full. Remove {gone}, unused since second {entry[2]}
    cache[key] = (source[key], now + ttl, now)
    refresh()  #: Second {now}: {key} is {reason}. Fetch it, valid until second {now + ttl}
    return source[key]

for now, key in [(0, "A"), (2, "B"), (4, "C"), (6, "A"), (8, "D"), (10, "change A"), (12, "A"), (18, "A"), (27, "A"), (29, "B")]:
    if key.startswith("change"):
        source["A"] += 1
        if delete_on_change:
            cache.pop("A", None)
        refresh()  #: Second {now}: the data behind A changes. The cache {"entry is deleted" if delete_on_change else "does not know that"}
    else:
        get(key)
print(f"hits {hits}, misses {misses}, old answers {stale}")
