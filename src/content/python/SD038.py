#@ map memtable; title=Memtable (in memory, sorted)
#@ buckets files; at=looking; title=Files on disk, newest first
#@ stat writes, files on disk:len(files), files opened for one read:opened
#$ very fast writes ; reads look into several files
import bisect
capacity = 3  #? Size of the memtable 2..5
memtable, files, looking, opened, writes = {}, [], None, 0, 0

def put(key, value):
    global memtable, writes
    writes += 1
    memtable[key] = value
    memtable = dict(sorted(memtable.items()))  #: Write {key}={value} into memory. No disk search needed
    if len(memtable) >= capacity:
        files.insert(0, [f"{k}={v}" for k, v in memtable.items()])
        memtable = {}  #: The memtable is full: write it to disk as one sorted file. {len(files)} file(s) now

def get(key):
    global looking, opened
    opened, looking = 0, None
    if key in memtable:  #: {key} is still in memory || {key} is not in memory
        return memtable[key]
    for looking in range(len(files)):
        opened += 1
        keys = [entry.split("=")[0] for entry in files[looking]]
        spot = bisect.bisect_left(keys, key)
        if spot < len(keys) and keys[spot] == key:  #: File {looking} contains {key}. It is the newest version, stop || File {looking} does not contain {key}, look into the next older one
            return files[looking][spot].split("=")[1]
    return None

for key, value in [("d", 1), ("a", 1), ("k", 1), ("a", 2), ("m", 1), ("b", 1), ("a", 3), ("z", 1), ("c", 1)]:
    put(key, value)
print("a =", get("a"), "after opening", opened, "file(s)")
print("d =", get("d"), "after opening", opened, "file(s)")
before = sum(len(f) for f in files)
newest = {}
for file in files:
    for entry in file:
        k, v = entry.split("=")
        newest.setdefault(k, v)
files, looking = [[f"{k}={v}" for k, v in sorted(newest.items())]], None  #: Compaction: merge all files into one and keep only the newest version of each key
print("entries on disk:", before, "->", len(files[0]))
print("d =", get("d"), "after opening", opened, "file(s)")
