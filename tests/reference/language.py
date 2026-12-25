from collections import deque, Counter, defaultdict, OrderedDict, namedtuple
from dataclasses import dataclass, field
from functools import lru_cache, reduce
import heapq, math, random, bisect, itertools, json, hashlib, zlib, hmac
from copy import deepcopy
@dataclass
class P:
    x: int
    y: float = 2.5
    tags: list = field(default_factory=list)
    def n(self): return self.x * self.y
p = P(3); p.tags.append("a"); print(p, p.n(), p == P(3, 2.5, ["a"]))
@dataclass(frozen=True, order=True)
class Q:
    a: int
    b: str
print(sorted([Q(2,"z"),Q(1,"y")]), {Q(1,"y"): 5}[Q(1,"y")])
class Node:
    count = 0
    def __init__(self, v, nxt=None):
        self.v = v; self.next = nxt
        Node.count += 1
    def __repr__(self): return f"Node({self.v!r})"
    def __iter__(self):
        c = self
        while c:
            yield c.v
            c = c.next
    @property
    def big(self): return self.v > 2
    @staticmethod
    def make(*vs, **kw):
        h = None
        for v in reversed(vs): h = Node(v, h)
        return h
    @classmethod
    def one(cls): return cls(1)
h = Node.make(1, 2, 3); print(list(h), h, Node.count, h.next.next.big, Node.one().v)
class Animal:
    def __init__(self, name): self.name = name
    def speak(self): raise NotImplementedError("no sound")
class Dog(Animal):
    def __init__(self, name): super().__init__(name); self.k = 1
    def speak(self): return f"{self.name} says woof"
print(Dog("Rex").speak())
try: Animal("x").speak()
except NotImplementedError as e: print("caught", e, type(e).__name__, repr(e))
class MyErr(ValueError):
    def __init__(self, msg, code): super().__init__(msg); self.code = code
try: raise MyErr("bad", 7)
except (KeyError, ValueError) as e: print(e, e.code, isinstance(e, ValueError))
finally: print("fin")
for bad in [lambda: [1][5], lambda: {}["q"], lambda: 1/0, lambda: 5//0, lambda: 5%0, lambda: int("x"), lambda: "a"+1, lambda: 1+"a", lambda: None.x, lambda: [].pop(), lambda: deque().popleft(), lambda: {[]:1}, lambda: math.sqrt(-1), lambda: next(iter([])), lambda: undefined_name, lambda: (1,2)[3], lambda: "abc".index("z"), lambda: [3].remove(1), lambda: min([]), lambda: 3 < "a", lambda: len(5), lambda: 5(), lambda: float("abc")]:
    try: bad()
    except Exception as e: print(type(e).__name__, "|", e)
def f(a, b=2, *args, c=3, **kw): return (a, b, args, c, kw)
print(f(1), f(1, 5, 6, 7, c=8, z=9), f(*[1, 2], **{"c": 4}))
for call in [lambda: f(), lambda: Dog(), lambda: P(), lambda: h.make2()]:
    try: call()
    except Exception as e: print(type(e).__name__, "|", e)
def gen(n):
    for i in range(n):
        got = yield i
        if got: yield got * 100
    return "end"
g = gen(3); print(next(g), g.send(5), list(g))
def outer():
    c = 0
    def inc():
        nonlocal c
        c += 1
        return c
    return inc
i = outer(); i(); print(i())
def flat(x):
    for y in x:
        if isinstance(y, list): yield from flat(y)
        else: yield y
print(list(flat([1,[2,[3,4]],5])))
print(0.1+0.2, 1e16, 1e-5, 1/3, 2.0, 1e22, 123456789.123, float("inf"), -0.0, 5e-324, 1.5e300, 100000000000000000.0)
print(round(2.5), round(0.5), round(1.005, 2), round(2.675, 2), round(-1.5), round(1234, -2), round(3.14159, 3), round(0.125, 2))
print(f"{3.14159:.2f} {0.125:.2f} {42:05d} {1234567:,} {0.256:.1%} {255:#x} {255:08b} {'hi':>6}|{'hi':<6}|{'hi':^6}| {-5:+d} {3:+d} {1e10:.3e} {0.0001234:g} {1234567.0:g} {12.0:.3g} {True} {None} {1.5:6.1f} {'x':*^7} {1234.5:,.2f}")
w=10; print(f"{'abc':>{w}} {3+4=} {'q'!r:>5} {[1,2]} {{x}}")
print(7//2, -7//2, 7%3, -7%3, 7%-3, 2**10, 2**100, 2**-1, 7.5//2, -7.5%2, 10**20//3, (10**20)%7, 1<<40, 0xff & ~0xf, -1>>1, 5^3, ~5)
print([1,2,3][::-1], "hello"[1:4], "hello"[-3:], [0]*3, (1,)+(2,), "ab"*2, list(range(10))[2:8:3], [1,2,3,4][-2:])
a=[1,2,3,4,5]; a[1:3]=[9]; del a[0]; a.insert(1, 7); a.extend([1]); a.sort(reverse=True); print(a, a.index(7), a.count(1))
print(Counter("mississippi").most_common(2), Counter("aab"), Counter("aab")["z"], Counter("aab")-Counter("a"), Counter("aab")+Counter("b"))
d=defaultdict(list); d["a"].append(1); print(d, dict(d), d.get("zz"))
o=OrderedDict(a=1,b=2); o.move_to_end("a"); print(o, o.popitem(last=False), list(o.items()))
Pt=namedtuple("Pt","x y"); q=Pt(1,2); print(q, q.x+q.y, q._replace(x=5), tuple(q))
hq=[5,3,8,1]; heapq.heapify(hq); heapq.heappush(hq,0); print(hq, heapq.heappop(hq), hq, heapq.nlargest(2,hq), heapq.nsmallest(2,[(2,'b'),(1,'a')]))
print(bisect.bisect_left([1,2,2,3],2), bisect.bisect([1,2,2,3],2))
random.seed(42); print(random.random(), random.randint(1,100), random.choice("abc"), random.sample(range(100),5), random.uniform(1,2), random.gauss(0,1), random.expovariate(2), random.randrange(0,10,2), random.choices([1,2,3],weights=[1,1,8],k=4))
L=list(range(8)); random.shuffle(L); print(L, random.getrandbits(40), random.Random(3).random(), random.Random(10**30).randint(1,1000))
print(hashlib.sha256(b"abc").hexdigest()[:16], zlib.crc32(b"hello"), int(hashlib.sha256("k1".encode()).hexdigest(),16)%1000, hmac.new(b"k",b"m",hashlib.sha256).hexdigest()[:12])
print(json.dumps({"a":[1,2.0,None,True],"b":{"c":"é\n"}}), json.dumps({"b":1,"a":2},sort_keys=True,indent=2), json.loads('{"x":[1,2.5,"y",null]}'), json.dumps([1,2],separators=(",",":")))
@lru_cache(maxsize=None)
def fib(n): return n if n<2 else fib(n-1)+fib(n-2)
print(fib(90), fib.cache_info())
print(list(itertools.combinations([1,2,3],2)), list(itertools.permutations("ab")), list(itertools.accumulate([1,2,3])), list(itertools.islice(itertools.count(5),3)), list(itertools.product([0,1],repeat=2)), list(itertools.chain([1],[2])), [(k,list(v)) for k,v in itertools.groupby("aabb")])
print("a,b,,c".split(","), " x  y ".split(), "abc".upper(), "a-b".partition("-"), "x".join(["1","2"]), "Hello World".title(), "abc".find("z"), "aXbX".replace("X","-",1), "7".zfill(3), "ab\tc\n".strip(), "héllo😀"[-1], len("héllo😀"), "héllo😀".encode(), "é".encode("utf-8").hex(), b"\xc3\xa9".decode(), "%d-%s-%.2f" % (1,"a",2.5))
print(sorted({3,1,2}), {1,2}|{3}=={1,2,3}, {1,2}<{1,2,3}, frozenset([1]), set(), sorted("bca",key=ord,reverse=True), sorted([(1,'b'),(1,'a')],key=lambda t:t[0]))
x,*y,z=[1,2,3,4]; print(x,y,z); (a1,b1),c1=(1,2),3; print(a1,b1,c1)
print([i*j for i in range(3) for j in range(3) if i!=j], {k:v for k,v in zip("ab",[1,2])}, {i%2 for i in range(5)}, sum(i for i in range(5)), any(x>3 for x in [1,5]), all([]))
print(type(1), type("a").__name__, type(p), isinstance(True,int), 1==1.0, "a"<"b", [1,2]<[1,3], (1,"a")<(1,"b"), None is None, not [], 3 if [] else 4)
if (n:=len("abcd"))>3: print("walrus",n)
while True:
    n-=1
    if n==2: continue
    if n<1: break
else: print("no")
for q2 in range(3): pass
else: print("for-else", q2)
print(deepcopy({"a":[1,{2:3}]}), max("abc","de",key=len), min([3,1,2]), max([1,5],default=0), max([],default=-1), abs(-3), divmod(17,5), pow(3,100,7), bin(5), hex(255), chr(97), ord("a"), sum([0.1]*10), sum([[1],[2]],[]))
print(1_000_000, 0b101, 1e3, .5, 'it\'s', "it's", 'say "hi"', 'a\\b', r"\n", """multi
line""", ("a" "b"), 5 .__class__.__name__ if False else "", math.inf>5, math.ceil(2.1), math.floor(-2.1), math.log2(8), math.gcd(12,18), math.comb(5,2), math.isclose(0.1+0.2,0.3), math.factorial(20), math.pi)
def rec(n): return rec(n+1)
try: rec(0)
except RecursionError as e: print("deep:", e)
class Stack:
    def __init__(self): self.a=[]
    def __len__(self): return len(self.a)
    def __contains__(self,x): return x in self.a
    def __getitem__(self,i): return self.a[i]
    def __eq__(self,o): return self.a==o.a
    def __lt__(self,o): return len(self)<len(o)
    def __add__(self,o): s=Stack(); s.a=self.a+o.a; return s
    def __bool__(self): return True
    def __enter__(self): print("in"); return self
    def __exit__(self,*e): print("out", e[0].__name__ if e[0] else None); return True
    def __call__(self,x): self.a.append(x); return self
s=Stack()(1)(2); print(len(s), 2 in s, s[0], s==Stack()(1)(2), (s+s).a, bool(Stack()), sorted([s+s,s],)[0].a)
with s as t: raise ValueError("x")
print([*range(3), *"ab"], {**{"a":1},"b":2}, (*[1],2)); print(*[1,2,3], sep="-", end="!\n"); print(repr("a\nb"), str(1.0), [1.0,"a",None], (1,), {}, {"a":(1,2)})
assert True; 
try: assert 1==2, "nope"
except AssertionError as e: print("AE", e)
global_v=1
def setg():
    global global_v; global_v=5
setg(); print(global_v, reduce(lambda a,b:a*b,[1,2,3,4]), list(map(str,[1,2])), list(filter(None,[0,1,2])), list(enumerate("ab",1)), list(zip([1,2],"ab")), list(reversed([1,2])))
print(int(-3.7), int("ff",16), int("  42 "), float("2.5"), str([1,'a']), list("abc"), tuple([1]), bool([0]), 3.0==3, 10**18*10, 3*1.5, 2**0.5, 7/7, 1e100, 1.0e-10, 12345678901234567890)
