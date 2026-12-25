#@ system user>A, user>B, user>C; badge=copies; title=Three copies
#@ array answers; mark=[i for i in range(len(answers)) if answers[i] == "old"]; title=What the user sees over time (gold = old)
#@ stat time:time, read from:copy, jumped back:backwards
#$ waiting (strong) or old values (eventual) ; no free choice
mode = "any copy"  #? Read: "any copy"|"always the same copy"|"strong"
arrives = {"A": 1, "B": 3, "C": 6}
order = ["B", "A", "C", "A", "B", "C", "A", "C"]
copies = {name: "old" for name in arrives}
answers, time, backwards, copy = [], 0, False, ""  #: At time 0 the value changes from "old" to "new". It reaches the copies at the times {arrives}

waited = 0
if mode == "strong":
    waited = max(arrives.values())
    copies = {name: "new" for name in arrives}  #: Strong: the write is only confirmed when all copies have it. The writer waits {waited} time units @user>A,user>B,user>C
for time in range(len(order)):
    copy = "C" if mode == "always the same copy" else order[time]
    for name in copies:
        if time >= arrives[name] and copies[name] == "old":
            copies[name] = "new"  #: Time {time}: the new value arrives at copy {name} @{name}+
    seen = copies[copy]
    backwards = backwards or (seen == "old" and "new" in answers)
    answers.append(seen)  #: Time {time}: read from copy {copy}: "{seen}" @user>{copy}
print(f"{mode}: {answers}")
print("old answers:", answers.count("old"), " jumped back in time:", backwards, " writer waited:", waited)
