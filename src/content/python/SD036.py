#@ table compare; cols=question|model|records opened; at=-1; title=Work per question
#@ text document; title=One document
#@ graph graph; at=person; visited=found; directed=1; title=Graph
#$ the model fits the question ; other questions become harder
import json
document, compare, found, person = "", [], [], None
courses = {"ml": {"title": "ML", "teacher": "Rao", "lessons": [{"n": 1, "video": "v1"}, {"n": 2, "video": "v2"}]}, "sql": {"title": "SQL", "teacher": "Lee", "lessons": [{"n": 1, "video": "v3"}, {"n": 2, "video": "v1"}]}}
document = json.dumps(courses["ml"], indent=1)
compare.append(("show the course page", "document", 1))  #: The document holds everything for the page: 1 read

tables = {"courses": 1, "teachers": 1, "lessons": 2}
compare.append(("show the course page", "tables", sum(tables.values())))  #: The tables need {sum(tables.values())} rows from {len(tables)} tables

opened, users = 0, []
for key, course in courses.items():
    opened += 1
    if any(lesson["video"] == "v1" for lesson in course["lessons"]):
        users.append(key)  #: Which courses use video v1? Open the document "{key}" and search: yes
compare.append(("which courses use v1?", "document", f"all {opened}"))
compare.append(("which courses use v1?", "tables", f"{len(users)} by index"))  #: With an index on lessons.video, tables find the {len(users)} rows directly

sessions = {"s-81": {"user": "Ana"}}
compare.append(("who is session s-81?", "key-value", 1))  #: A session is found by its key: {sessions["s-81"]["user"]}. Nothing else is needed

graph = {"Ana": ["Ben", "Cem"], "Ben": ["Dia"], "Cem": ["Dia", "Eli"], "Dia": [], "Eli": []}
for person in graph["Ana"]:
    for other in graph[person]:
        if other not in found:
            found.append(other)  #: Ana follows {person}, who follows {other}
compare.append(("followed by Ana's friends?", "graph", f"{len(graph['Ana'])} hops wide"))
for row in compare:
    print(f"{row[0]:<28}{row[1]:<11}{row[2]}")
print("suggestions for Ana:", found)
