#@ system Tutor>model>answer; badge=badge; title=The model is plugged in from outside
#@ table runs; cols=who|model|answer; at=-1; title=Same class, different models
#$ easy to test and to swap ; one more parameter
from abc import ABC, abstractmethod

class Model(ABC):
    @abstractmethod
    def ask(self, prompt): ...

class PaidModel(Model):
    calls = 0
    def ask(self, prompt):
        PaidModel.calls += 1  #: The real model costs money. Call number {PaidModel.calls} @Tutor>model
        return f"long answer about {prompt}"

class FakeModel(Model):
    def ask(self, prompt):  #: The fake model answers at once, for free, and always the same @Tutor>model+
        return "42"

class Tutor:
    def __init__(self, model):  #: Tutor receives a {type(model).__name__}. It does not create one
        self.model = model
    def explain(self, topic):
        answer = self.model.ask(topic)
        return answer.upper()  #: Tutor only knows that a model can "ask" @model>answer

runs, badge = [], {}
for who, model in (("a student", PaidModel()), ("the test", FakeModel())):
    badge = {"model": type(model).__name__}
    runs.append((who, type(model).__name__, Tutor(model).explain("graphs")))
assert Tutor(FakeModel()).explain("anything") == "42"
for row in runs:
    print(row)
print("paid calls:", PaidModel.calls)
