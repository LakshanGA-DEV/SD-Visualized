#@ system users>Chennai, users>Berlin, users>Lima, Chennai>origin, Berlin>origin, Lima>origin; badge=badge; title=Edges near the users
#@ table log; cols=city|file|answer from|ms; at=-1; title=Requests
#@ stat average ms:round(total / count), asked at the origin:origin_reads
#$ short distances ; old copies until the name changes
distance = {"Chennai": 220, "Berlin": 120, "Lima": 200}
edge_ms = 15
use_cdn = True  #? Use the CDN: True|False
edges, badge, log = {city: set() for city in distance}, {}, []
total = count = origin_reads = 0

def get(city, name, cache_control="public"):
    global origin_reads
    if use_cdn and name in edges[city]:
        return "edge", edge_ms  #: The edge in {city} has {name}: {edge_ms} ms @users>{city}+
    origin_reads += 1
    if use_cdn and cache_control == "public":
        edges[city].add(name)
        badge[city] = f"{len(edges[city])} file(s)"  #: The edge in {city} fetches {name} from the origin and keeps a copy @users>{city}>origin
        return "origin", distance[city] + edge_ms
    return "origin", distance[city]  #: {name} comes from the origin: {distance[city]} ms @users>{city}>origin

requests = [("Chennai", "app.js"), ("Chennai", "app.js"), ("Berlin", "app.js"), ("Chennai", "logo.svg"), ("Chennai", "app.js"), ("Lima", "app.js"), ("Berlin", "app.js"), ("Chennai", "logo.svg"), ("Berlin", "/api/me")]
for city, name in requests:
    source, ms = get(city, name, "private" if name.startswith("/api") else "public")
    total += ms
    count += 1
    log.append((city, name, source, ms))
without = sum(distance[city] for city, name in requests)
print(f"average {total / count:.0f} ms, without CDN {without / count:.0f} ms")
print("requests at the origin:", origin_reads, "of", count)
print("personal data at an edge:", any("/api/me" in files for files in edges.values()))
