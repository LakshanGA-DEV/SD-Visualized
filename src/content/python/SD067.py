#@ table raw; cols=id|name|date|score; at=i; title=Raw data
#@ table clean; cols=id|name|date|score; at=-1; title=Clean data
#@ table rejected; cols=id|reason; title=Rejected
#@ stat step, rows in:len(raw), rows out:len(clean), rejected:len(rejected)
#$ one clean form for all ; rules must be maintained
raw = [(1, " ana ", "2026-01-05", "8"), (2, "Ben", "05.01.2026", "7"), (2, "Ben", "05.01.2026", "7"), (3, "CEM", "yesterday", "9"), (4, "Dia", "2026-01-06", ""), (5, "Eli", "2026-01-07", "10")]
clean, rejected, step, i = [], [], "extract", None  #: Extract: {len(raw)} rows from two sources with different date formats

def parse_date(text):
    if "." in text:
        d, m, y = text.split(".")
        return f"{y}-{m}-{d}"
    if text.count("-") == 2:
        return text
    raise ValueError(f"date '{text}'")

def transform(row):
    number, name, day, score = row
    if not score:
        raise ValueError("score is missing")
    return number, name.strip().title(), parse_date(day), int(score) * factor

factor = 1
step, seen = "transform", set()
for i, row in enumerate(raw):
    if row[0] in seen:
        continue  #: Row {i}: id {row[0]} was there before. Skip the duplicate
    seen.add(row[0])
    try:
        clean.append(transform(row))  #: Row {i}: cleaned to {clean[-1]}
    except ValueError as error:
        rejected.append((row[0], str(error)))  #: Row {i}: set aside, because of: {error}
i, step = None, "load"
assert len(clean) + len(rejected) == len(seen)
assert all(0 <= row[3] <= 10 for row in clean)  #: Checks before loading: no row is lost, all scores are between 0 and 10
for row in clean:
    print(row)
print("rejected:", rejected)
factor, step = 10, "transform again"
clean = [transform(row) for row in dict((r[0], r) for r in raw).values() if row[0] not in dict(rejected)]  #: The rule changes: scores in percent. The raw data is still there, so compute everything again
print("after the new rule:", [row[3] for row in clean])
