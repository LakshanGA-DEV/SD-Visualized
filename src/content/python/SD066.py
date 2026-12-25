#@ lanes bars; lanes=happened|arrived|window; title=Events in time; unit=s; now=now
#@ table results; cols=window|counted|correct|ready at; at=-1; title=Results of the stream
#$ fresh results ; state, windows and late events
#~ patience=0,2,4,6,8 ; wrong windows:wrong, result delay s:patience
patience = 5  #? Wait for late events … s 0..8
size = 10
events = [(1, 1), (4, 4), (8, 9), (12, 12), (9, 13), (17, 17), (23, 23), (19, 24)]
bars, results, windows, now, wrong = [], [], {}, 0, 0
closed = set()

def close(until):
    global wrong
    for start in sorted(windows):
        if start not in closed and start + size + patience <= until:
            closed.add(start)
            correct = sum(start <= t < start + size for t, _ in events)
            wrong += windows[start] != correct
            results.append((f"{start} to {start + size}", windows[start], correct, start + size + patience))
            bars.append(("window", start, start + size, f"{windows[start]}", "done" if windows[start] == correct else "bad"))  #: Close the window {start} to {start + size}: counted {windows[start]}, correct would be {correct}

for happened, now in events:
    close(now)
    start = happened // size * size
    bars.append(("happened", happened, happened + 0.7, "", "a"))
    bars.append(("arrived", now, now + 0.7, "", "a" if now - happened < 3 else "d"))
    if start in closed:
        continue  #: An event from second {happened} arrives at {now}, but its window is closed. It is not counted
    windows[start] = windows.get(start, 0) + 1  #: Second {now}: an event from second {happened} belongs to the window {start} to {start + size}
now = 40
close(now)
print("stream:", [(r[0], r[1]) for r in results], " wrong windows:", wrong)
batch = {}
for happened, _ in events:
    batch[happened // size * size] = batch.get(happened // size * size, 0) + 1  #: Batch: in the evening all events are there. Counting is simple and complete
print("batch: ", sorted(batch.items()))
