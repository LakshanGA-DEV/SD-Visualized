#@ system data>train>validate>artifact>inference, requests>inference; badge=badge; title=From data to prediction
#@ plane points; lines=line; title=Training data and the learned line
#@ map artifact; title=Artifact
#$ repeatable from data to prediction ; more parts than one script
xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
ys = [3.1, 4.9, 7.0, 9.2, 10.8, 13.1, 15.2, 17.0, 19.1, 20.9]
points, line, artifact, badge = list(zip(xs, ys)), [], {}, {}
train, test = points[:8], points[8:]
badge["data"] = f"{len(train)} + {len(test)} points"  #: Split the data: {len(train)} points for training, {len(test)} for the test @data

def prepare(x, mean):
    return x - mean

mean = sum(x for x, y in train) / len(train)
badge["data"] = f"mean {mean}"  #: The preparation learns the mean {mean} from the training part only @data
px = [prepare(x, mean) for x, y in train]
slope = sum(a * y for a, (x, y) in zip(px, train)) / sum(a * a for a in px)
base = sum(y for x, y in train) / len(train)
line = [((1, base + slope * prepare(1, mean)), (10, base + slope * prepare(10, mean)), "a")]
badge["train"] = f"slope {slope:.2f}"  #: Train: the best line has the slope {slope:.2f} @data>train

def predict(x, model):
    return model["base"] + model["slope"] * prepare(x, model["mean"])

model = {"slope": slope, "base": base, "mean": mean}
error = sum(abs(predict(x, model) - y) for x, y in test) / len(test)
badge["validate"] = f"error {error:.2f}"
good = error < 0.5  #: Validate with data the model has never seen: average error {error:.2f}. Good enough: {good} @train>validate
if good:
    artifact = {"version": 1, "slope": round(slope, 3), "base": round(base, 3), "mean": mean, "error": round(error, 3)}  #: Save model and preparation together as one artifact @validate>artifact

answer = predict(8, artifact)
badge["inference"] = f"{answer:.1f}"  #: A request with x = 8. The artifact brings the right mean, prediction {answer:.1f} @artifact>inference,requests>inference
wrong = artifact["base"] + artifact["slope"] * prepare(8, 8)
badge["inference"] = f"{wrong:.1f}?"  #: If inference uses its own mean (here 8), the prediction is {wrong:.1f}: wrong, without any error message @requests>inference!
print(f"y = {slope:.2f}x + {base - slope * mean:.2f}, test error {error:.2f}")
print(f"prediction for 8: {answer:.1f}, with the wrong preparation {wrong:.1f}, off by {abs(answer - wrong):.1f}")
