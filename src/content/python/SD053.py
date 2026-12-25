#@ system app>shard_0, app>shard_1, app>shard_2; badge=badge; title=Which shard?
#@ buckets shards; at=target; title=Users on each shard
#@ stat method, query, shards asked:asked
#$ more data and writes than one machine can hold ; queries across shards
import zlib
method = "hash"  #? Split by: "hash"|"range"
shards, badge = [[], [], []], {}
target, asked, query = None, 0, ""

def shard_of(user):
    if method == "range":
        return min(user // 500, 2)
    return zlib.crc32(str(user).encode()) % 3

for user in range(1001, 1013):
    target = shard_of(user)
    shards[target].append(user)
    badge = {f"shard_{i}": f"{len(s)} users" for i, s in enumerate(shards)}  #: User {user} belongs to shard {target} @app>shard_{target}
sizes = [len(s) for s in shards]
print(f"by {method}: users per shard {sizes}")

query, target = "orders of user 1007", shard_of(1007)
asked = 1  #: The query contains the key, so only shard {target} is asked @app>shard_{target}
print(query, "->", asked, "shard")
query, target = "orders above 100", None
asked = 3  #: No key in the query: ask all shards and combine the answers @app>shard_0,app>shard_1,app>shard_2
print(query, "->", asked, "shards")
moved = sum(1 for user in range(1001, 1013) if zlib.crc32(str(user).encode()) % 4 != zlib.crc32(str(user).encode()) % 3)
print("a 4th shard with hash % 4 would move", moved, "of 12 users")
