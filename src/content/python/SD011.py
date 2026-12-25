#@ system input>load>average>show>screen; badge=badge; title=One module per concern
#@ map touched; title=Lines to change when the input format changes
#$ change and test one part at a time ; more names and files
import json

def load(text):  #: load knows the format, and nothing else @input>load
    if text.startswith("{"):
        return json.loads(text)
    return {name: int(grade) for name, grade in (line.split(",") for line in text.split("\n"))}

def average(grades):  #: average knows the rule. It never sees files or screens @load>average
    return round(sum(grades.values()) / len(grades), 2)

def show(value, grades):  #: show knows how it looks @average>show>screen
    return f"{len(grades)} students, average {value}"

def report(text):
    grades = load(text)
    return show(average(grades), grades)

badge = {}
print(report("Ana,8\nBen,6\nCem,10"))
badge = {"load": "changed", "average": "same", "show": "same"}  #: The input becomes JSON. Only load had to change @load+
print(report('{"Ana": 8, "Ben": 6, "Cem": 10}'))
touched = {"one big function": 9, "with modules": 2}  #: Fewer lines to touch means fewer new mistakes
print(touched)
