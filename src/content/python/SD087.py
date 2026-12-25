#@ system model>check>tools, check>person, tools>diary; badge=badge; title=The model proposes, the program decides
#@ table diary; cols=step|tool|result; at=-1; title=Diary (stored after each step)
#@ stat step:step, limit:max_steps, paid:paid
#$ open tasks can be solved ; borders and a diary are needed
max_steps = 8  #? Most steps 2..10
approve = True  #? The person approves the payment: True|False
diary, badge, paid, step = {}, {}, 0, 0
crashed = False
PERMITTED = {"search": "read", "compare": "read", "pay": "ask first", "mail": "ask first"}

class Crash(Exception):
    pass

def tool(name):
    global paid
    if name == "pay":
        paid += 1
    return {"search": "3 courses", "compare": "ML for 20", "pay": "receipt 1", "mail": "sent"}[name]

plan = ["search", "delete_user", "compare", "pay", "mail"]

def run(crash_after=None):
    global step, crashed
    for step, name in enumerate(plan, 1):
        if step > max_steps:
            return "stopped: limit of steps"  #: Step {step} is above the limit of {max_steps}. Stop
        if step in [row for row in diary]:
            badge["diary"] = f"step {step} done"  #: Step {step} ({name}) is in the diary: "{diary[step][1]}". Do not do it again @diary
            continue
        if name not in PERMITTED:
            diary[step] = (name, "refused")
            badge["check"] = "refused"  #: The model wants "{name}". It is not permitted, whatever the model says @model>check!
            continue
        if PERMITTED[name] == "ask first":
            badge["person"] = "yes" if approve else "no"  #: "{name}" changes something. Ask the person: {"yes" if approve else "no"} @model>check>person
            if not approve:
                diary[step] = (name, "not approved")
                return "stopped: not approved"
        result = tool(name)
        diary[step] = (name, result)
        badge["tools"] = name  #: Run "{name}": {result}. Store the result in the diary @model>check>tools>diary
        if name == crash_after and not crashed:
            crashed = True
            raise Crash
    return "finished"

try:
    end = run(crash_after="pay")
except Crash:
    badge = {"model": "restart"}  #: The program crashes right after the payment. Restart from the beginning of the plan @model!
    end = run()
for number, (name, result) in diary.items():
    print(number, name, "->", result)
print(end, "- paid", paid, "time(s)")
