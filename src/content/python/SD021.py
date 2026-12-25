#@ seq wire; actors=sender|receiver; title=On the wire
#@ array tcp; title=TCP gives the program
#@ array udp; title=UDP gives the program
#$ complete and in order (TCP) ; waiting for confirmations
import random
random.seed(4)
loss = 30  #? Lost packets in % 0..70 by 10
packets = ["H", "e", "l", "l", "o", "!"]
wire, tcp, udp = [], [], []

for number, letter in enumerate(packets):  #: UDP: send packet {number} and forget it @sender>receiver
    lost = random.randrange(100) < loss
    wire.append(("sender", "receiver", f"UDP {letter}" + (" (lost)" if lost else ""), "bad" if lost else "a"))
    if not lost:
        udp.append(letter)

wire = [("sender", "receiver", "SYN: hello?"), ("receiver", "sender", "SYN-ACK: yes"), ("sender", "receiver", "ACK: let's go")]  #: TCP first opens a connection with three messages
arrived, missing, rounds, sent = {}, list(range(len(packets))), 0, 0
while missing:
    rounds += 1  #: Round {rounds}: send the packets {missing}
    for number in missing:
        sent += 1
        lost = random.randrange(100) < loss
        wire.append(("sender", "receiver", f"#{number} {packets[number]}" + (" (lost)" if lost else ""), "bad" if lost else "a"))
        if not lost:
            arrived[number] = packets[number]
    missing = [n for n in range(len(packets)) if n not in arrived]
    wire.append(("receiver", "sender", f"missing: {missing}" if missing else "all received", "done"))
    tcp = []
    while len(tcp) in arrived:
        tcp.append(arrived[len(tcp)])  #: The receiver hands over only what has no gap before it: {"".join(tcp)}
print("UDP delivers:", "".join(udp))
print("TCP delivers:", "".join(tcp), "with", sent, "packets in", rounds, "round(s)")
