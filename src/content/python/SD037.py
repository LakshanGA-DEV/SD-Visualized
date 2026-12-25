#@ system browser>API>database, browser>bucket; badge=badge; title=Upload with a presigned URL
#@ array parts; done=sent; title=Parts of the file
#@ map bucket; title=Bucket
#@ table rows; cols=id|owner|object key; title=Database
#$ cheap, large, durable ; slower than a disk, whole objects only
import hashlib
bucket, rows, badge, sent, transfers = {}, [], {}, [], 0
content = b"A small book about trees and graphs."
fail_part = 2  #? Which part fails at first? 0..4
size = 8
parts = [content[i:i + size].decode() for i in range(0, len(content), size)]  #: The browser splits the file of {len(content)} bytes into {len(parts)} parts
key = hashlib.sha256(content).hexdigest()[:12]
badge = {"API": "allows 5 min"}  #: The API checks the user and gives a signed address for the key {key} @browser>API
received, attempts = {}, 0
todo = list(range(len(parts)))
while todo:
    attempts += 1
    for number in todo:
        transfers += 1
        if number == fail_part and attempts == 1:
            badge["bucket"] = f"part {number} lost"  #: Part {number} gets lost on the way @browser>bucket!
            continue
        received[number] = parts[number]
        sent.append(number)  #: Part {number} goes straight to the bucket, not through your server @browser>bucket
    todo = [n for n in range(len(parts)) if n not in received]
whole = "".join(received[n] for n in range(len(parts))).encode()
same = hashlib.sha256(whole).hexdigest()[:12] == key
bucket[f"uploads/{key}"] = f"{len(whole)} bytes"  #: All parts are there. The checksum is right: {same}
rows.append((1, "Ana", f"uploads/{key}"))  #: The database only stores the card: who owns which key @API>database
print("transfers:", transfers, "for", len(parts), "parts, checksum right:", same)

again = hashlib.sha256(content).hexdigest()[:12]
rows.append((2, "Ben", f"uploads/{again}"))
bucket[f"uploads/{again}"] = f"{len(content)} bytes"  #: Ben uploads the same file. Same content, same key: it is stored once
print("rows:", len(rows), " objects:", len(bucket))
