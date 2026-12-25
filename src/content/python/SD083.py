#@ array days; mark=[i for i, d in enumerate(days) if d < day]; title=Days on which Ana answered (gold = before the quiz)
#@ table rows; cols=quiz on day|value back then|value today; at=-1; title=Feature: answers so far
#@ hbar cost; title=Predictions computed per day
#$ batch: cheap, online: fresh ; features must match in both
#~ visitors=100,1000,5000,20000 ; online:visitors * 3, batch:users
users = 10000  #? Registered users 1000..50000 by 1000
visitors = 5000  #? Users who come per day 100..20000 by 100
days = [1, 2, 4, 6, 7, 9]
rows, day, cost = [], 1, {}
today = 10

def answers_before(day):
    return sum(d < day for d in days)  #-

for quiz_day, result in [(3, "failed"), (5, "passed"), (8, "passed")]:
    day = quiz_day
    then, now = answers_before(quiz_day), answers_before(today)
    rows.append((quiz_day, then, now))  #: Quiz on day {quiz_day}: at that time Ana had given {then} answers. Today it is {now}. Training must use {then}
leak = all(row[2] == len(days) for row in rows)  #: With today's value, every row would have {len(days)}: the feature would be useless and from the future

cost["online"] = visitors * 3  #: Online: {visitors} visitors × 3 pages = {visitors * 3} predictions per day
cost["batch"] = users  #: Batch: one prediction for each of the {users} users, also for those who do not come
cheaper = min(cost, key=cost.get)
print("features for training:", [row[1] for row in rows], " with leakage:", [row[2] for row in rows])
print("predictions per day:", cost, "->", cheaper, "computes less")
table = {"Ana": "course: graphs", "Ben": "course: SQL"}
for user in ("Ana", "Zoe"):
    answer = table.get(user, "popular courses")  #: Batch in the daytime: look up "{user}" → {answer}
    print(user, "->", answer)
