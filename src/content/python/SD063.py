#@ system queue>worker>effects; badge=badge; title=One worker that crashes once
#@ queue queue; title=Queue
#@ array effects; title=Effects (what really happened)
#@ stat mode, crash at message:crash_at
#$ late ack: nothing is lost ; work may be repeated
from collections import deque
mode = "at least once"  #? Guarantee: "at most once"|"at least once"|"at least once + ids"
crash_at = 2  #? Crash at message 1..4
queue, effects, done_ids, badge = deque([1, 2, 3, 4]), [], set(), {}
crashed = False

while queue:
    message = queue[0]  #: The worker takes message {message} @queue>worker
    if mode == "at most once":
        queue.popleft()  #: Ack first: the broker deletes message {message} @worker>queue
        if message == crash_at and not crashed:
            crashed = True
            continue  #: Crash before the work! Message {message} is gone for ever @worker!
        effects.append(message)  #: Do the work of message {message} @worker>effects
        continue
    if mode == "at least once + ids" and message in done_ids:
        queue.popleft()
        continue  #: Message {message} has been done before (its id is stored). Only confirm it @worker>queue
    effects.append(message)
    done_ids.add(message)  #: Do the work of message {message} @worker>effects
    if message == crash_at and not crashed:
        crashed = True
        continue  #: Crash before the ack! The broker will deliver message {message} again @worker!
    queue.popleft()  #: Ack: the broker deletes message {message} @worker>queue
lost = [m for m in (1, 2, 3, 4) if m not in effects]
twice = [m for m in (1, 2, 3, 4) if effects.count(m) > 1]
print(f"{mode}: effects {effects}, lost {lost}, twice {twice}")
