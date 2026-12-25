#@ system client>validation>service; title=Check at the door
#@ table checks; cols=request|status|answer; at=-1; title=Requests
#@ stat field:name, value:value
#$ errors are found early and explained ; schemas must be maintained
SCHEMA = {
    "question": {"type": str, "required": True, "min": 1, "max": 200},
    "top_k": {"type": int, "default": 5, "min": 1, "max": 20},
    "language": {"type": str, "default": "en"},
}

def validate(body):
    clean, errors = {}, []
    for name, rule in SCHEMA.items():
        value = body.get(name, rule.get("default"))
        size = len(value) if isinstance(value, str) else value
        if value is None:  #: "{name}" is required but missing || "{name}" is {value!r}
            errors.append(f"{name} is required")
        elif type(value) is not rule["type"]:
            errors.append(f"{name} must be {rule['type'].__name__}")
        elif not rule.get("min", size) <= size <= rule.get("max", size):  #: "{name}" is outside {rule["min"]} to {rule["max"]} || "{name}" is fine
            errors.append(f"{name} must be between {rule['min']} and {rule['max']}")
        else:
            clean[name] = value
    errors += [f"{name} is unknown" for name in body if name not in SCHEMA]
    return clean, errors

checks = []
for body in [{"question": "What is a heap?"}, {"question": "", "top_k": 500}, {"top_k": "5"}, {"question": "Hi", "langauge": "ta"}]:
    clean, errors = validate(body)
    if errors:  #: Refuse at the door with {len(errors)} clear message(s) @client>validation! || Everything fits. Missing fields got their defaults: {clean} @client>validation>service
        checks.append((str(body), 422, "; ".join(errors)))
    else:
        checks.append((str(body), 200, str(clean)))
for row in checks:
    print(row[1], row[2])
