#@ lanes bars; lanes=server writes|polling|SSE; title=When each word becomes visible; unit=ms; now=now
#@ hbar delay; title=Average delay per word (ms)
#@ stat time:now, polling requests:requests, SSE requests:1
#$ words appear when they are written ; an open connection per user
#~ interval=200,400,600,1000,1500,2000 ; requests, average delay ms:delay["polling"]
interval = 1000  #? Ask every … ms 200..2000 by 200
words = ["Trees", "are", "graphs", "without", "any", "cycle", "in them"]
written = [300 * (i + 1) for i in range(len(words))]
bars, requests, seen, late, now = [], 0, 0, 0, 0
delay = {}
for word, time in zip(words, written):
    now = time
    bars.append(("server writes", time, time + 120, word, "a"))
    bars.append(("SSE", time + 20, time + 140, word, "done"))  #: {time} ms: the server writes "{word}". With SSE it is visible 20 ms later
now = 0
while seen < len(words):
    now += interval
    requests += 1
    new = [i for i in range(seen, len(words)) if written[i] <= now]
    late += sum(now + 20 - written[i] for i in new)
    seen += len(new)
    bars.append(("polling", now, now + 120, f"+{len(new)}", "d" if new else "bad"))  #: {now} ms: request {requests} brings {len(new)} new word(s)
delay = {"polling": round(late / len(words)), "SSE": 20}
print("polling:", requests, "requests, average delay", delay["polling"], "ms")
print("SSE: 1 request, average delay 20 ms")
