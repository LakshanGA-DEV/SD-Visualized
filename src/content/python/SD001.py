#@ system student>app>documents, app>answers, app>quizzes; title=Study assistant
#@ table results; cols=requirement|priority|result; at=-1; title=Acceptance tests
#$ everybody agrees when it is done ; time to write it down
def upload(app, name):
    if not name.endswith(".pdf"):
        return "rejected"
    app["documents"].append(name)
    return "stored"

def ask(app, question):
    for name in app["documents"]:
        if question in name:
            return f"answer from {name}, page 1"
    return "not found in your documents"

def check(requirement, priority, passed, part):
    results.append((requirement, priority, "pass" if passed else "FAIL"))  #: "A student can {requirement}": {"works" if passed else "is missing"} @student>app>{part}

app, results = {"documents": []}, []
check("upload a PDF", "must", upload(app, "biology.pdf") == "stored", "documents")
check("not upload other files", "must", upload(app, "virus.exe") == "rejected", "documents")
check("ask and see the source", "must", "page" in ask(app, "biology"), "answers")
check("hear when nothing is found", "must", ask(app, "history").startswith("not found"), "answers")
check("generate a quiz", "should", "quiz" in app, "quizzes")
done = [r for r in results if r[2] == "pass"]
musts = [r for r in results if r[1] == "must"]
print(len(done), "of", len(results), "requirements met")
print("ready for a first release:", all(r[2] == "pass" for r in musts))  #: All "must" requirements pass, so a first release is possible: {_ is None}
