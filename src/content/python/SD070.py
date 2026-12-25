#@ array events; at=offset; done=saved[0]; title=Event log (green = before the last checkpoint)
#@ stat sum in memory:total, saved position:saved[0], saved sum:saved[1], events processed:processed
#@ table partitions; cols=partition|events; title=Order within partitions
#$ continue and correct ; storage, and some work twice
#~ every=1,2,3,4,8 ; processed in total:processed, checkpoints written:written
every = 3  #? Checkpoint after … events 1..8
import zlib
events = [5, 2, 7, 1, 4, 3, 6, 2]
saved, total, offset, processed, written = (0, 0), 0, 0, 0, 0

def consume(crash_before=None):
    global total, offset, saved, processed, written
    offset, total = saved  #: Start from the last checkpoint: position {saved[0]}, sum {saved[1]}
    while offset < len(events):
        if offset == crash_before:
            return "crash"  #: Crash before event {offset}! The sum in memory is lost
        total += events[offset]
        processed += 1
        offset += 1  #: Add {events[offset - 1]}. The sum is {total}
        if offset % every == 0:
            saved = (offset, total)
            written += 1  #: Checkpoint: save position {offset} and sum {total} together
    return "finished"

print(consume(crash_before=5), "saved:", saved)
print(consume(), "sum:", total, " correct:", total == sum(events))
print("events processed:", processed, "for", len(events), "events, checkpoints:", written)

partitions = {0: [], 1: []}
for user, action in [("Ana", "created"), ("Ben", "created"), ("Ana", "paid"), ("Ben", "deleted"), ("Ana", "sent")]:
    p = zlib.crc32(user.encode()) % 2
    partitions[p].append(f"{user} {action}")  #: The key "{user}" always goes to partition {p}, so the order for {user} is kept
print(partitions)
