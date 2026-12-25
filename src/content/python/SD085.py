#@ system question>embed>search>answer, documents>search; badge=badge; title=RAG
#@ plane space; at=q; title=Passages as points (near = similar meaning)
#@ table hits; cols=passage|vector|words|combined; title=Hits
#$ answers with sources ; quality depends on retrieval
import math
passages = {"git revert takes back a change": (0.95, 0.20), "a branch is a line of work": (0.80, 0.45), "error E-4711: disk is full": (0.15, 0.80), "trees have no cycles": (-0.70, 0.60)}
questions = {"how do I undo a commit": (0.98, 0.15), "what does E-4711 mean": (0.55, 0.65), "best pizza in town": (-0.80, -0.25)}
threshold = 0.6  #? Smallest similarity 0..0.95 by 0.05
space, q, hits, badge = [(x, y, name[:10]) for name, (x, y) in passages.items()], None, [], {}  #: The index is built: each passage is a point

def cosine(a, b):
    return (a[0] * b[0] + a[1] * b[1]) / (math.hypot(*a) * math.hypot(*b))

def words(text):
    return {w for w in text.lower().replace(":", "").split() if len(w) > 3}

def retrieve(question, vector):
    rows = []
    for name, v in passages.items():
        rows.append([name, round(cosine(vector, v), 2), len(words(question) & words(name))])
    by_vector = sorted(rows, key=lambda r: -r[1])
    by_words = [r for r in sorted(rows, key=lambda r: -r[2]) if r[2]]
    for r in rows:
        score = 1 / (60 + by_vector.index(r))
        if r in by_words:
            score += 1 / (60 + by_words.index(r))
        r.append(round(score, 4))
    return sorted(rows, key=lambda r: -r[3])

for question, vector in questions.items():
    q = vector
    badge = {"question": question[:16]}  #: "{question}" becomes a point too @question>embed
    hits = retrieve(question, vector)
    best = hits[0]  #: Compare with all passages. Best hit: "{best[0]}", similarity {best[1]}, {best[2]} common word(s) @embed>search,documents>search
    if best[1] < threshold and not best[2]:
        reply = "I find nothing about this in your documents."  #: Nothing is near enough. Better an honest "not found" than an invention @search>answer!
    else:
        reply = f"{best[0]} [source: {list(passages).index(best[0]) + 1}]"  #: The model gets this passage and answers with the source @search>answer
    print(f"{question}\n   -> {reply}")
