#@ stat open value:open_budget["left"], protected value:budget.left()
#@ table calls; cols=call|result; at=-1; title=Calls on the protected budget
#$ rules cannot be broken by accident ; a few more lines
class Budget:
    def __init__(self, limit):
        self._bookings = [limit]

    def left(self):
        return sum(self._bookings)

    def spend(self, tokens):
        if tokens <= 0:  #: Refuse {tokens}: the amount must be positive || The amount {tokens} is positive
            raise ValueError("amount must be positive")
        if tokens > self.left():  #: Refuse {tokens}: only {self.left()} left || {tokens} fits into the {self.left()} that are left
            raise ValueError(f"only {self.left()} left")
        self._bookings.append(-tokens)  #: Booked. {self.left()} left

open_budget = {"left": 100}
budget, calls = Budget(100), []
open_budget["left"] -= 110  #: Without a hood, any line can break the rule: the open budget is now {open_budget["left"]}
for amount in [60, 50, -5, 40]:
    try:
        budget.spend(amount)
        calls.append((f"spend({amount})", f"ok, {budget.left()} left"))
    except ValueError as error:
        calls.append((f"spend({amount})", f"refused: {error}"))
for row in calls:
    print(row[0], "->", row[1])
print("open:", open_budget["left"], " protected:", budget.left())
