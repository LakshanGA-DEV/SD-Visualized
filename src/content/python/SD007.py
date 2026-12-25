#@ chart {"load": load[:hour + 1], "capacity": capacity}; x=hour; y=requests per second; title=Load and capacity
#@ stat hour, instances, lost requests per second:lost, instance-hours paid:paid
#$ capacity follows demand ; complexity, and a delay before new instances help
#~ maximum=1,2,3,4,5,6,8 ; instance-hours:paid, lost:lost_total
load = [80, 60, 150, 420, 510, 380, 240, 120, 60]
per_instance = 100
maximum = 5  #? Most instances allowed 1..8
instances, paid, lost_total = 1, 0, 0
capacity = []
for hour in range(len(load)):
    lost = max(0, load[hour] - instances * per_instance)
    lost_total += lost
    paid += instances
    capacity.append(instances * per_instance)  #: Hour {hour}: load {load[hour]}, {instances} instance(s) can do {capacity[-1]}. Lost: {lost}
    wanted = -(-load[hour] * 12 // (per_instance * 10))
    instances = max(1, min(maximum, wanted))  #: The scaler wants {wanted} for the next hour and gets {instances}
fixed = -(-max(load) // per_instance) * len(load)
print("instance-hours:", paid, "instead of", fixed, "with a fixed number for the peak")
print("requests per second lost, summed over the hours:", lost_total)
