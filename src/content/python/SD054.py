#@ plane points; circle=(0, 0, 1); a=[p for p in points if len(p[2]) == 2]; at=current; box=-1.35,-1.25,1.35,1.25; title=Ring (S = server, letters = keys)
#@ hbar share; title=Keys per server
#@ stat keys that move with % n:f"{moved_mod}%", with the ring:f"{moved_ring}%"
#$ only 1/n of the keys move ; hot keys stay hot
#~ virtual=1,2,5,10,20,50,100 ; largest share %:round(max(share.values()) / 10), moved %:moved_ring
import bisect, hashlib, math
virtual = 50  #? Places per server 1..100
def h(text):
    return int(hashlib.sha256(text.encode()).hexdigest()[:8], 16)  #-

def spot(text):
    angle = h(text) / 2 ** 32 * 2 * math.pi
    return round(math.sin(angle), 3), round(math.cos(angle), 3)  #-

def build(servers, places):
    return sorted((h(f"{s}-c{i}"), s) for s in servers for i in range(places))

def owner(ring, key):
    i = bisect.bisect(ring, (h(key), ""))
    return ring[i % len(ring)][1]

points, share, moved_mod, moved_ring, current = [], {}, 0, 0, None
small = build(["S1", "S2", "S3"], 1)
for s in ["S1", "S2", "S3"]:
    points.append((*spot(f"{s}-c0"), s))  #: Server {s} gets a place on the ring, computed from its name
for key in "abfks":
    current = (*spot(key), key)
    points.append(current)  #: Key {key} belongs to the next server clockwise: {owner(small, key)}

keys = [f"key{i}" for i in range(1000)]
four = build(["S1", "S2", "S3", "S4"], virtual)
five = build(["S1", "S2", "S3", "S4", "S5"], virtual)
share = {s: 0 for s in ["S1", "S2", "S3", "S4", "S5"]}
moved = 0
for key in keys:
    new = owner(five, key)
    share[new] += 1
    moved += new != owner(four, key)
moved_ring = round(moved / 10)
moved_mod = round(sum(h(k) % 4 != h(k) % 5 for k in keys) / 10)  #: From 4 to 5 servers: hash % n moves {moved_mod}% of the keys, the ring only {moved_ring}%
print("keys that move: with % n", moved_mod, "%, with the ring", moved_ring, "%")
print("keys per server:", share)
