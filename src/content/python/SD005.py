#@ table steps; cols=quantity|value|how; at=-1; title=Estimate
#@ hbar load; max=100; title=Load of the servers at the peak (%)
#$ the right order of magnitude ; only as good as the assumptions
#~ students=2000,5000,10000,20000,50000,100000 ; peak requests per second:round(peak, 2), servers
students = 10000  #? Students per day 1000..100000 by 1000
questions = 8  #? Questions per student 1..30
peak_factor = 4  #? Peak factor 1..10
model_seconds = 2
answers_per_server = 8
steps = []
per_day = students * questions
steps.append(("requests per day", per_day, f"{students} x {questions}"))  #: {per_day} questions per day
average = per_day / 86400
steps.append(("average per second", round(average, 2), "/ 86,400"))  #: Spread over the day: {round(average, 2)} per second
peak = average * peak_factor
steps.append(("peak per second", round(peak, 2), f"x {peak_factor}"))  #: At the busiest time about {round(peak, 2)} per second
at_once = peak * model_seconds
steps.append(("answers at the same time", round(at_once, 1), f"x {model_seconds} s each"))  #: Each takes {model_seconds} s, so about {round(at_once, 1)} run at once
servers = max(1, -(-at_once * 1.3 // answers_per_server))
servers = int(servers)
steps.append(("servers with 30% reserve", servers, f"/ {answers_per_server} per server"))  #: {servers} server(s) for {answers_per_server} answers each
storage = per_day * 365 * 2 / 1e6
steps.append(("GB per year", round(storage, 1), "2 KB per question"))  #: Storing every question for a year needs about {round(storage, 1)} GB
load = {f"server {i + 1}": round(100 * at_once / servers / answers_per_server, 1) for i in range(min(servers, 10))}
for name, value, how in steps:
    print(f"{name:<26}{value:>12}   {how}")
