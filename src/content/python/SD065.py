#@ chart lengths; x=second; y=waiting jobs; limit=limit; title=Length of the queue
#@ stat second:second, waiting:waiting, delay s:round(waiting / done_rate, 1), refused:refused
#$ bounded memory and waiting time ; some work is refused
#~ limit=5,10,20,40 ; longest delay s:round(limit / done_rate, 1), refused:refused
come = 5  #? Jobs per second in 1..10
done_rate = 3  #? Jobs per second out 1..10
limit = 10  #? Size of the queue 5..40 by 5
waiting = unlimited = refused = second = 0
lengths = {"with limit": [(0, 0)], "without limit": [(0, 0)]}
for second in range(1, 21):
    space = limit - waiting + done_rate
    accepted = min(come, max(0, space))
    refused += come - accepted
    waiting = max(0, waiting + accepted - done_rate)
    unlimited = max(0, unlimited + come - done_rate)
    lengths["with limit"].append((second, waiting))
    lengths["without limit"].append((second, unlimited))  #: Second {second}: {come} come, {accepted} accepted, {done_rate} can be done. Waiting: {waiting}. Without a limit: {unlimited}
print(f"with a limit of {limit}: {waiting} waiting, delay {waiting / done_rate:.1f} s, refused {refused}")
print(f"without a limit: {unlimited} waiting, delay {unlimited / done_rate:.1f} s, and growing" if come > done_rate else "the workers are fast enough")
