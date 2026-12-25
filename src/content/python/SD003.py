#@ system browser>API>retrieval>document_store, API>model, API>database; title=High-level design
#@ seq calls; title=What travels between the parts
#@ stat hops:len(calls), requirement:requirement
#$ one shared picture ; it must be kept up to date
flows = {
    "ask a question": [("browser", "API", "question"), ("API", "retrieval", "find passages"), ("retrieval", "document_store", "top 3"), ("API", "model", "question + passages"), ("model", "API", "answer"), ("API", "browser", "answer + sources")],
    "upload a file": [("browser", "API", "PDF"), ("API", "document_store", "save the file"), ("API", "database", "save the title"), ("API", "browser", "done")],
}
requirement = "ask a question"  #? Follow this requirement: "ask a question"|"upload a file"
calls = []
for source, target, message in flows[requirement]:
    calls.append((source, target, message))  #: {source} sends "{message}" to {target} @{source}>{target}
used = sorted({part for call in calls for part in call[:2]})
print(requirement, "needs", len(calls), "calls and touches", ", ".join(used))
