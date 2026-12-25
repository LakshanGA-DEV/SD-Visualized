#@ chart history; x=step; y=satisfied users in %; title=Old and new version
#@ table steps; cols=step|share new|users new|satisfied new|decision; at=-1; title=Release
#@ stat serving, share of new:f"{share}%", collected feedback:len(feedback)
#$ mistakes reach few users ; several steps instead of one
#~ new_quality=50,60,70,80,90 ; users who saw the new version:reached, share at the end %:share
import random, zlib
random.seed(7)
old_quality = 70
new_quality = 77  #? Quality of the new version 40..95
steps, history, feedback = [], {"old": [], "new": []}, []
serving, share, reached = "old", 0, 0

def group(user):
    return zlib.crc32(f"user{user}".encode()) % 100  #-

agree = sum(random.random() < 0.85 for _ in range(200)) / 2
steps.append(("shadow", "0%", 0, "-", "continue"))  #: Shadow: the new version answers 200 real questions, but nobody sees it. {agree:g}% of the answers agree with the old one
for step, share in enumerate([5, 25, 100], 1):
    users = range(2000)
    new = [u for u in users if group(u) < share]
    old = [u for u in users if group(u) >= share] or [0] * 1000
    reached = max(reached, len(new))
    happy_new = 100 * sum(random.randrange(100) < new_quality for _ in new) / len(new)
    happy_old = 100 * sum(random.randrange(100) < old_quality for _ in old) / len(old)
    history["new"].append((step, round(happy_new, 1)))
    history["old"].append((step, round(happy_old, 1)))  #: {share}% of the users get the new version: {happy_new:.0f}% satisfied, with the old one {happy_old:.0f}%
    feedback += [f"user{u}" for u in new[:20] if u % 3 == 0]
    if happy_new < happy_old - 3:
        steps.append((f"step {step}", f"{share}%", len(new), f"{happy_new:.0f}%", "roll back"))
        share = 0  #: The stop rule says: more than 3 points worse. Everybody gets the old version again
        break
    steps.append((f"step {step}", f"{share}%", len(new), f"{happy_new:.0f}%", "continue" if share < 100 else "done"))
else:
    serving = "new"  #: All steps are fine. The new version serves everybody, and the old one stays ready
for row in steps:
    print(row)
print("serving:", serving, " users who saw the new version:", reached)
print("feedback with permission for the next test set:", len(feedback))
