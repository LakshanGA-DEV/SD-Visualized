#@ system client>API>retrieval>model>database; badge=stages; title=Requests per second each stage can do
#@ hbar stages; at=slowest; title=Capacity
#@ table scores; cols=option|score; title=Weighted score
#$ effort goes where it helps ; measuring first
#~ factor=1,2,3,4,6,8,10 ; whole system per second:result
stages = {"API": 500, "retrieval": 120, "model": 20, "database": 800}
slowest = min(stages, key=stages.get)
before = stages[slowest]  #: The system can do {before} per second, because {slowest} cannot do more @{slowest}!
stages["API"] *= 2  #: Double the API: the system still does {min(stages.values())} per second @API+
factor = 4  #? Improve the model by this factor 1..10
stages["model"] *= factor
slowest = min(stages, key=stages.get)
result = stages[slowest]  #: Improve the model ×{factor}: now {result} per second. The limit is {slowest} @model+,{slowest}!
print("before:", before, " after:", result, " limited by:", slowest)

weights = {"speed": 3, "cost": 2, "effort": 1}
options = {"bigger GPU": {"speed": 9, "cost": 2, "effort": 8}, "smaller model": {"speed": 8, "cost": 9, "effort": 6}, "cache answers": {"speed": 5, "cost": 9, "effort": 7}}
scores = []
for name, marks in options.items():
    scores.append((name, sum(weights[c] * marks[c] for c in weights)))  #: {name}: {scores[-1][1]} points with speed ×3, cost ×2, effort ×1
scores.sort(key=lambda s: -s[1])
print("decision:", scores)
