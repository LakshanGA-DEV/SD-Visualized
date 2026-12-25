#@ system user>API>database, API>model_A, API>model_B; badge=badge; down=down; title=Chain with one copied part
#@ hbar down_hours; title=Hours down per month
#$ fewer and shorter failures ; copies and care cost money
#~ model=95,97,98,99,99.5,99.9 ; one model %:round(100 * chain, 3), two models %:round(100 * with_copy, 3)
api, database = 99.9, 99.9
model = 99.5  #? Availability of one model in % 95..99.9 by 0.1
badge = {"API": f"{api}%", "database": f"{database}%", "model_A": f"{model}%", "model_B": "off"}
down = []
chain = api / 100 * database / 100 * model / 100  #: Without a copy, all three must work: {round(100 * chain, 2)}% @user>API,API>database,API>model_A
down = ["model_A"]  #: If the only model fails, the whole system is down @API>model_A!
badge["model_B"] = f"{model}%"
both_fail = (1 - model / 100) ** 2  #: With a second, independent model, both must fail together: {both_fail:.4%} of the time @API>model_B
with_copy = api / 100 * database / 100 * (1 - both_fail)  #: The system now reaches {round(100 * with_copy, 2)}% @user>API,API>database,API>model_B
hours = 30 * 24
down_hours = {"one model": round(hours * (1 - chain), 2), "two models": round(hours * (1 - with_copy), 2)}  #: Hours down per month: {down_hours["one model"]} against {down_hours["two models"]}
print(f"one model:  {chain:.3%}")
print(f"two models: {with_copy:.3%}")
mtbf, mttr = 500, 2
print(f"fails every {mtbf} h, repaired in {mttr} h: {mtbf / (mtbf + mttr):.3%}")
print(f"repaired in 15 minutes: {mtbf / (mtbf + 0.25):.3%}")
