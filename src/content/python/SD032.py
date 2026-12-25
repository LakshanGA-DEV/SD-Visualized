#@ text query; title=SQL
#@ table students; cols=id|name; at=i; title=students
#@ table answers; cols=student_id|score; at=matched; title=answers
#@ table result; cols=name|answers|average; title=Result
#$ one language for all questions ; think in tables, not in loops
query = "SELECT s.name, COUNT(a.score), AVG(a.score)\nFROM students s\nLEFT JOIN answers a ON a.student_id = s.id\nGROUP BY s.id, s.name\nHAVING COUNT(a.score) >= 1\nORDER BY AVG(a.score) DESC"
students = [(1, "Ana"), (2, "Ben"), (3, "Cem"), (4, "Dia")]
answers = [(1, 7), (4, 9), (1, 9), (2, 6), (1, 8), (4, 10)]
result, matched, i = [], [], None

groups = []
for i in range(len(students)):
    number, name = students[i]
    matched = [j for j in range(len(answers)) if answers[j][0] == number]
    groups.append((name, [answers[j][1] for j in matched]))  #: JOIN and GROUP BY: {name} (id {number}) belongs to {len(matched)} answer(s)
i, matched = None, []
for name, scores in groups:
    average = sum(scores) / len(scores) if scores else None
    if len(scores) >= 1:  #: HAVING: {name} has {len(scores)} answer(s), so the group stays. Average {average} || HAVING: {name} has no answers, so the group is dropped
        result.append((name, len(scores), average))
result.sort(key=lambda row: -row[2])  #: ORDER BY: the best average comes first
for row in result:
    print(row)

lost = [name for name, scores in groups if not scores]
print("an INNER JOIN would never show:", lost)
queries_in_loop = 1 + len(students)
print("one join: 1 query, one query per student:", queries_in_loop)
