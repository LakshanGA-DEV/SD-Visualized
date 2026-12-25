#@ lanes bars; title=Red = open a connection, green = query; unit=ms
#@ stat pool size:size, last answer after:finish, waited longest:longest
#$ no opening per request, limited load ; waiting when all are in use
#~ size=1,2,3,4,6,8,12 ; last answer ms:finish, longest wait ms:longest
size = 3  #? Pool size 1..12
opening, query, requests = 50, 20, 12
bars, longest, finish = [], 0, 0
free = [0] * size
for c in range(size):
    bars.append((f"connection {c + 1}", 0, opening, "open", "bad"))
    free[c] = opening  #: Connection {c + 1} is opened once, before the first request
for r in range(requests):
    c = free.index(min(free))
    start = free[c]
    longest = max(longest, start - opening)
    free[c] = start + query
    finish = max(finish, free[c])
    bars.append((f"connection {c + 1}", start, start + query, r + 1, "done"))  #: Request {r + 1} borrows connection {c + 1} after waiting {start - opening} ms and gives it back at {start + query} ms
without = opening + query
print(f"pool of {size}: all {requests} answers after {finish - opening} ms (plus {opening} ms once), {size} connections")
print(f"no pool: {without} ms for each request, {requests} connections at the same time")
