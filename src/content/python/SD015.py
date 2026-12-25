#@ system settings>factory>strategy>chunks; badge=badge; title=The factory picks a strategy by name
#@ map made; title=Chunks from each strategy
#$ new variants without touching old code ; one more level to follow
def by_sentence(text):
    return [s.strip() for s in text.split(".") if s.strip()]

def by_size(text, size=20):
    return [text[i:i + size] for i in range(0, len(text), size)]

class ForeignSplitter:
    def do_split(self, *, txt, sep):
        return {"parts": txt.split(sep)}

def by_comma(text):  #: The adapter translates our call into the foreign one @strategy+
    return ForeignSplitter().do_split(txt=text, sep=", ")["parts"]

STRATEGIES = {"sentence": by_sentence, "size": by_size, "comma": by_comma}

def make_splitter(name):
    if name not in STRATEGIES:
        raise ValueError(f"unknown strategy: {name}")
    return STRATEGIES[name]  #: The factory returns the strategy "{name}" @settings>factory>strategy

text = "Trees are graphs, simple ones. Every node has one parent."
made, badge = {}, {}
for name in ["sentence", "size", "comma"]:
    badge = {"settings": name}
    split = make_splitter(name)
    made[name] = split(text)  #: Same call, different result: {len(made[name])} chunks @strategy>chunks
for name, chunks in made.items():
    print(f"{name:<9}{len(chunks)} {chunks}")
