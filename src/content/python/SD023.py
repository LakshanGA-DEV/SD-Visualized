#@ seq wire; actors=browser|listener|server; title=What travels (the listener can read all of it)
#@ stat browser secret:secret_a, server secret:secret_b, result
#$ private and unchanged ; one round trip more at the start
import hashlib, hmac
wire = [("browser", "server", "GET /login password=cat", "bad")]  #: Plain HTTP: the listener reads the password
secret_a = secret_b = None
result = ""
p, g = 23, 5
a, b = 6, 15  #: Each side invents a secret number: {a} and {b}. They never send it
wire = [("browser", "server", "hello, I speak TLS"), ("server", "browser", "certificate for example.com")]
trusted = {"example.com": "signed by a known authority"}
ok = "example.com" in trusted  #: The browser checks the certificate: is it for this name, and signed by an authority it trusts? {ok}
A, B = pow(g, a, p), pow(g, b, p)
wire += [("browser", "server", f"public number {A}"), ("server", "browser", f"public number {B}")]  #: Only the numbers {A} and {B} are sent. The listener sees them
secret_a = pow(B, a, p)  #: The browser computes {B}^{a} mod {p} = {secret_a}
secret_b = pow(A, b, p)  #: The server computes {A}^{b} mod {p} = {secret_b}. Both now share a secret that was never sent
key = hashlib.sha256(str(secret_a).encode()).digest()

def seal(text):
    stream = hashlib.sha256(key + b"1").digest()
    data = bytes(x ^ y for x, y in zip(text.encode(), stream))
    return data, hmac.new(key, data, hashlib.sha256).hexdigest()[:8]

def open_seal(data, tag):
    if hmac.new(key, data, hashlib.sha256).hexdigest()[:8] != tag:  #: The tag does not fit: somebody changed the message || The tag fits: the message is unchanged
        return "refused"
    return bytes(x ^ y for x, y in zip(data, hashlib.sha256(key + b"1").digest())).decode()

data, tag = seal("password=cat")
wire.append(("browser", "server", data.hex()[:16] + "…", "done"))  #: The listener now sees only noise
result = open_seal(data, tag)
print("server reads:", result)
changed = bytes([data[0] ^ 1]) + data[1:]
wire.append(("listener", "server", "changed message", "bad"))
result = open_seal(changed, tag)
print("after a change on the way:", result)
print("sent:", A, B, " shared secret:", secret_a, secret_b)
