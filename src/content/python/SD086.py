#@ system app>gateway>cache, gateway>small_model, gateway>large_model; badge=badge; title=One door to the models
#@ table log; cols=request|goes to|cost; at=-1; title=Bill
#@ hbar context; max=window; title=Context budget (tokens)
#@ stat spent:round(spent, 4), budget, without gateway:round(plain, 4)
#$ one overview, one limit ; one more hop
budget = 0.014  #? Budget 0.002..0.05 by 0.002
prices = {"small_model": (0.25, 1.25), "large_model": (2.5, 12.5)}
window = 4000
context = {"system text": 300, "sources": 1500, "history": 2600, "answer": 600}
badge, log, cache, spent, plain, routed = {}, [], {}, 0, 0, 0

while sum(context.values()) > window:
    context["history"] -= 400  #: {sum(context.values()) + 400} tokens do not fit into {window}. Leave out the oldest round of the history

def price(model, tokens_in, tokens_out):
    a, b = prices[model]
    return (tokens_in * a + tokens_out * b) / 1e6

def ask(question, hard, tokens_in, tokens_out):
    global spent, plain, routed
    plain += price("large_model", tokens_in, tokens_out)
    if question in cache:
        log.append((question, "cache", 0))
        badge["cache"] = "hit"  #: "{question}" was asked before: free of charge from the cache @app>gateway>cache+
        return "ok"
    model = "large_model" if hard else "small_model"
    cost = price(model, tokens_in, tokens_out)
    routed += cost
    if spent + cost > budget:
        log.append((question, "refused", 0))
        badge["gateway"] = "budget!"  #: "{question}" would cost {cost:.4f}, but only {budget - spent:.4f} is left. Refuse before the call @app>gateway!
        return "budget used up"
    spent += cost
    cache[question] = True
    log.append((question, model, round(cost, 4)))
    badge["gateway"] = f"{spent:.4f}"  #: "{question}" is {"hard" if hard else "simple"}, so it goes to the {model.replace("_", " ")}. Cost {cost:.4f} @app>gateway>{model}
    return "ok"

for question, hard, tokens_in, tokens_out in [("what is a tree", False, 800, 200), ("prove Dijkstra", True, 1500, 600), ("what is a tree", False, 800, 200), ("translate this", False, 1200, 400), ("what is a tree", False, 800, 200), ("review my design", True, 1800, 300)]:
    ask(question, hard, tokens_in, tokens_out)
for row in log:
    print(f"{row[0]:<20}{row[1]:<14}{row[2]}")
print(f"spent {spent:.4f} of {budget}, everything on the large model: {plain:.4f}, with routing and cache: {routed:.4f}")
print("context:", context, "=", sum(context.values()))
