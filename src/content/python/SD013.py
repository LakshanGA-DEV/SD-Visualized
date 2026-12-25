#@ graph list(uses); edges=[(a, b) for a in uses for b in uses[a]]; at=changed; bad=sorted(reached); directed=1; layout=layers; title=A → B means A uses B (red = may break)
#@ stat design:design, changed:changed, may break:len(reached)
#$ a change stays local ; some passing of data
def affected(uses, changed):
    reached, line = set(), [changed]
    while line:
        module = line.pop()
        for other in uses:
            if module in uses[other] and other not in reached:
                reached.add(other)  #: {other} uses {module}, so it may break too
                line.append(other)
    return reached

changed = "settings"  #? Module that changes: "settings"|"storage"|"model"
tangled = {"app": ["model", "storage", "report", "settings"], "report": ["model", "storage", "settings"], "model": ["storage", "settings"], "storage": ["settings"], "settings": []}
clean = {"app": ["model", "storage", "report", "settings"], "report": [], "model": [], "storage": [], "settings": []}
result, reached = {}, set()
for design, uses in (("tangled", tangled), ("clean", clean)):
    reached = affected(uses, changed)
    result[design] = len(reached)  #: In the {design} design, a change of {changed} can break {len(reached)} module(s)
print("modules that may break when", changed, "changes:", result)
