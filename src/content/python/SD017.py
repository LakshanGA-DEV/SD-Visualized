#@ system shop>stock, shop>payment, shop>mail; badge=badge; down=down; title=An order with separate services
#@ lanes bars; title=Time for one order; unit=ms
#@ stat availability of the chain %:round(100 * chain, 2), order:state
#$ teams and scaling are independent ; network calls that are slow and can fail
#~ hop=1,5,10,20,40,80 ; order takes ms:clock
hop = 20  #? Network time per call in ms 1..100
mail_works = False  #? Mail service is up: False|True
bars, badge, down = [], {}, [] if mail_works else ["mail"]
clock, state, chain = 0, "started", 1.0
for service, needed in (("stock", True), ("payment", True), ("mail", False)):
    bars.append((service, clock, clock + hop, "call", None if service not in down else "bad"))
    clock += hop
    chain *= 0.999
    if service in down:
        badge[service] = "timeout"
        state = "ok, mail later" if not needed else "failed"  #: {service} does not answer. The order can be saved without it: "{state}" @shop>{service}!
        continue
    badge[service] = "done"  #: {service} answers after {hop} ms. The order has taken {clock} ms so far @shop>{service}
if state == "started":
    state = "ok"
badge["shop"] = state  #: The shop answers the customer after {clock} ms: "{state}"
ten = 0.999 ** 10  #: All three are up together {chain:.2%} of the time. With ten services in a row it would be {ten:.2%}
print("order:", state, "after", clock, "ms")
print(f"all three up together: {chain:.4%} of the time")
print("chain of 10 services:", f"{ten:.2%}")
