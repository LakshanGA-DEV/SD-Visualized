#@ system user>who_are_you>may_you>document; badge=badge; title=Two gates
#@ table log; cols=user|request|answer; at=-1; title=Requests
#$ only the right people ; a check at each request
import hashlib, hmac
check_owner = True  #? Check the owner: True|False

def slow_hash(password, salt, rounds=200):
    value = (salt + password).encode()
    for _ in range(rounds):
        value = hashlib.sha256(value).digest()
    return value.hex()[:16]  #-

users = {"ana": ("s1", slow_hash("cat", "s1"), "student"), "ben": ("s2", slow_hash("cat", "s2"), "student"), "rao": ("s3", slow_hash("owl", "s3"), "teacher")}
documents = {7: ("ana", "notes of Ana"), 8: ("ben", "notes of Ben")}
log, badge = [], {}
same = users["ana"][1] == users["ben"][1]  #: Ana and Ben use the same password, but with different salts the stored hashes differ: {not same}

def login(name, password):
    if name not in users:
        return None
    salt, stored, role = users[name]
    return name if hmac.compare_digest(slow_hash(password, salt), stored) else None

def read(name, password, number):
    user = login(name, password)
    badge = {"who_are_you": user or "unknown"}
    if user is None:
        return "401 who are you?"  #: The password is wrong. Stop at the first gate @user>who_are_you!
    owner, text = documents[number]
    role = users[user][2]  #: This is {user}, a {role} @user>who_are_you
    if check_owner and owner != user and role != "teacher":
        return "403 not yours"  #: Document {number} belongs to {owner}, not to {user}. Stop at the second gate @who_are_you>may_you!
    return f"200 {text}"  #: Allowed: {user} reads "{text}" @who_are_you>may_you>document

for name, password, number in [("ana", "cat", 7), ("ana", "dog", 7), ("ana", "cat", 8), ("rao", "owl", 8)]:
    log.append((name, f"GET /documents/{number}", read(name, password, number)))
for row in log:
    print(f"{row[0]:<5}{row[1]:<20}{row[2]}")
leak = any(row[0] == "ana" and "Ben" in row[2] for row in log)
print("Ana can read Ben's notes:", leak)
