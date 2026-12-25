#@ graph ["closed", "open", "half-open"]; edges=[("closed", "open"), ("open", "half-open"), ("half-open", "closed"), ("half-open", "open")]; at=state; directed=1; title=State of the breaker
#@ lanes bars; lanes=model|breaker; title=Calls (green ok, red timeout, gold fallback); unit=s
#@ stat call:n, state, failures in a row:failures, waited s:round(waited, 1)
#$ fast failure, the rest keeps running ; one more state to watch
#~ threshold=1,2,3,5,8 ; seconds waited:round(waited, 1), full answers:good
threshold = 3  #? Open after … failures 1..8
pause = 4
timeout = 2.0
state, failures, opened, n, waited, good = "closed", 0, 0, 0, 0.0, 0
bars, answers = [], []

def model(n):
    return not 3 <= n <= 12

for n in range(1, 21):
    if state == "open":
        if n - opened >= pause:
            state = "half-open"  #: The pause is over. Let one test call through
        else:
            bars.append(("breaker", n, n + 0.8, "", "d"))
            answers.append("fallback")  #: Call {n}: the breaker is open. Give the fallback at once, without waiting
            continue
    if model(n):
        waited += 0.3
        good += 1
        failures, state = 0, "closed"
        bars.append(("model", n, n + 0.8, "", "done"))
        answers.append("full")  #: Call {n}: the model answers. The breaker is closed
    else:
        waited += timeout
        failures += 1
        bars.append(("model", n, n + 0.8, "", "bad"))
        answers.append("fallback")
        if state == "half-open" or failures >= threshold:
            state, opened = "open", n  #: Call {n}: timeout after {timeout} s. {failures} failure(s) in a row, so the breaker opens
        else:
            state = "closed"  #: Call {n}: timeout after {timeout} s. {failures} of {threshold} failures
wasted = sum(1 for b in bars if b[4] == "bad") * timeout
print(f"waited for the dead model: {wasted:.0f} s, without a breaker: {10 * timeout:.0f} s")
print("full answers:", good, " fallback answers:", answers.count("fallback"), " errors shown to users: 0")
