#@ system app>cache, app>database, cache>database; badge=badge; down=down; title=Where a write goes
#@ stat strategy, write number:n, cache:cache, database:database, database writes:db_writes
#$ depends on the strategy ; the faster, the more risk
strategy = "cache-aside"  #? Strategy: "cache-aside"|"write-through"|"write-back"
crash = False  #? Cache crashes at the end: False|True
cache, database, db_writes, waited, n = None, 0, 0, 0, 0
badge, down = {}, []

def show():
    global badge
    badge = {"cache": "empty" if cache is None else cache, "database": database}

def write(value):
    global cache, database, db_writes, waited
    if strategy == "write-back":
        cache = value
        waited += 1
        show()  #: Write {value} into the cache only. The user waits 1 ms. The database still has {database} @app>cache
        return
    database = value
    db_writes += 1
    waited += 20
    cache = value if strategy == "write-through" else None
    show()  #: Write {value} into the database{" and the cache" if cache else ", then delete the cache entry"} @app>database,app>cache

def read():
    global cache
    if cache is None:
        cache = database
        show()  #: Miss: read {database} from the database and keep it @app>cache!,cache>database
    return cache

show()
for n in range(1, 6):
    write(n * 10)
    if n in (2, 5):
        value = read()  #: The app reads {value} @app>cache
if crash:
    cache, down = None, ["cache"]
    show()  #: The cache crashes. Everything that was only there is gone @cache!
elif strategy == "write-back":
    database = cache
    db_writes += 1
    show()  #: Later, the cache writes the last value to the database, once for all 5 writes @cache>database
print(f"{strategy}: {db_writes} database writes, users waited {waited} ms")
print("newest value: 50, database:", database, "->", "fine" if database == 50 else "LOST")
