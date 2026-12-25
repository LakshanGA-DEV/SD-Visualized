#@ system commit>tests>build>router, router>version_1, router>version_2; badge=badge; title=From commit to users
#@ table steps; cols=share of new|requests|errors new|decision; at=-1; title=Steps of the release
#@ stat failed requests:failed, now serving:serving
#$ mistakes hit few users ; numbers must be watched
#~ first=1,5,10,20,50,100 ; users hit by the mistake:failed
import random
random.seed(1)
bad = True  #? Version 2 contains a mistake: True|False
first = 5  #? First step: % of the requests 1..100
badge, steps, failed, serving = {}, [], 0, "version 1"
checks = {"lint": True, "tests": 128, "build": True}
badge["tests"] = "128 passed"  #: The commit runs through lint and tests. The mistake is not covered by a test @commit>tests
before = 1000 * 0.2  #: Delivered to everybody at once, a mistake of 20% would hit about {before:.0f} of the first 1,000 requests
badge["build"] = "image v2"  #: Build the image once. Exactly this image goes to production @tests>build
error_rate = {"version_1": 0.01, "version_2": 0.2 if bad else 0.01}
share = first
while True:
    requests = 1000
    to_new = requests * share // 100
    errors = sum(random.random() < error_rate["version_2"] for _ in range(to_new))
    failed += errors
    badge["version_1"], badge["version_2"] = f"{100 - share}%", f"{share}%"  #: {share}% of the requests go to version 2: {errors} of {to_new} fail @router>version_2
    if to_new and errors / to_new > 0.05:
        steps.append((f"{share}%", to_new, errors, "go back"))
        badge["version_1"], badge["version_2"] = "100%", "0%"  #: Error rate {errors / to_new:.0%} is too high. Send everything back to version 1 @router>version_2!
        break
    steps.append((f"{share}%", to_new, errors, "continue" if share < 100 else "done"))
    if share == 100:
        serving = "version 2"  #: All steps were fine. Version 2 serves everybody
        break
    share = min(100, share * 4)
for row in steps:
    print(row)
print("failed requests:", failed, " now serving:", serving)
print("without steps, a mistake of 20% would hit about", int(before), "of the first 1000 requests")
