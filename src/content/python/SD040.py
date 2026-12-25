#@ lanes line; lanes=data written|full backups|log copies|recovery; title=Timeline; unit=h; now=now
#@ stat hour:now, last safe point:safe, lost hours (RPO):lost, down for hours (RTO):down
#$ you can go back in time ; storage and practice
#~ every=2,4,6,12,24 ; hours lost without log:without_log, with log:lost
every = 12  #? Full backup every … hours 2..24 by 2
log_every = 1  #? Copy the log every … hours (0 = never) 0..6
accident = 41
line, backups, logs, now, safe, lost, down = [], [], [], 0, 0, 0, 0
line.append(("data written", 0, accident, "writes", "b"))
for now in range(0, accident, every):
    backups.append(now)
    line.append(("full backups", now, now + 1, f"{now}h", "done"))  #: Hour {now}: a full backup is written
if log_every:
    logs = list(range(log_every, accident + 1, log_every))
    line.extend(("log copies", hour, hour + 0.3, "", "a") for hour in logs)  #: Between the backups, the log is copied every {log_every} hour(s)
now = accident + 0.5  #: Hour {now}: someone deletes the table by mistake!
without_log = now - backups[-1]
safe = max(backups[-1], logs[-1] if logs else 0)
lost = now - safe  #: The last safe point is hour {safe}. {lost} hours of work are lost
size_gb = 200
restore = round(size_gb / 100, 1)
line.append(("recovery", now, now + restore, "restore", "d"))  #: Copy the full backup back: {size_gb} GB at 100 GB per hour takes {restore} hours
replay = round((safe - backups[-1]) * 0.1, 1)
line.append(("recovery", now + restore, now + restore + replay, "replay", "cur"))  #: Replay the log from hour {backups[-1]} to {safe}: about {replay} hours
down = round(restore + replay, 1)
print("backups at hours", backups, " last safe point: hour", safe)
print("data lost:", lost, "h (without the log:", without_log, "h)")
print("down for:", down, "h")
