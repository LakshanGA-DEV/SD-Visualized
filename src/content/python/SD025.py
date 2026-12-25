#@ seq wire; actors=your code|stub|server; title=A remote call
#@ array [f"{b:02x}" if type(b) is int else b for b in message]; title=Bytes of the message (hex)
#@ stat JSON bytes:json_size, protobuf bytes:len(message)
#$ small, typed messages ; not readable by eye
import json

def varint(n):
    out = []
    while True:
        byte = n & 127
        n >>= 7
        out.append(byte | (128 if n else 0))  #: Take 7 bits: {byte}. {"More follows, so set the first bit" if n else "This is the last byte"}
        if not n:
            return out

def encode(user):
    message.append(1 << 3 | 0)  #: Tag 08: field number 1, type "number"
    message.extend(varint(user["id"]))
    message.append(2 << 3 | 2)  #: Tag 12 (hex): field number 2, type "text"
    message.append(len(user["name"]))
    message.extend(user["name"].encode())  #: The length, then the letters of "{user["name"]}"

class Stub:
    def get_user(self, number):
        wire.append(("your code", "stub", f"get_user({number})"))  #: Your code calls a normal looking function
        wire.append(("stub", "server", "2 bytes over HTTP/2"))  #: The stub packs the argument and sends it
        encode(server_data[number])
        wire.append(("server", "stub", f"{len(message)} bytes"))
        wire.append(("stub", "your code", "User(150, 'Ana')", "done"))  #: The stub unpacks the answer into an object
        return server_data[number]

server_data = {150: {"id": 150, "name": "Ana"}}
wire, message, json_size = [], [], len(json.dumps({"id": 150, "name": "Ana"}))
user = Stub().get_user(150)
message = [f"{b:02x}" for b in message]
print(user)
print("JSON:", json_size, "bytes, Protocol Buffers:", len(message), "bytes:", " ".join(message))
