// Parts of the standard library that are written in Python and run by the engine itself.
export const LIB: Record<string, string> = {
  contextlib: `
class _Manager:
    def __init__(self, gen): self.gen = gen
    def __enter__(self): return next(self.gen)
    def __exit__(self, t, v, tb):
        if t is None:
            try: next(self.gen)
            except StopIteration: return False
            raise RuntimeError("generator didn't stop")
        try: self.gen.throw(v)
        except StopIteration: return True
        except BaseException as e:
            if e is v: return False
            raise
        raise RuntimeError("generator didn't stop after throw()")
def contextmanager(f):
    def make(*a, **k): return _Manager(f(*a, **k))
    make.__name__ = f.__name__
    return make
class suppress:
    def __init__(self, *kinds): self.kinds = kinds
    def __enter__(self): return None
    def __exit__(self, t, v, tb): return t is not None and issubclass(t, self.kinds)
class closing:
    def __init__(self, thing): self.thing = thing
    def __enter__(self): return self.thing
    def __exit__(self, *a): self.thing.close()
class nullcontext:
    def __init__(self, enter_result=None): self.enter_result = enter_result
    def __enter__(self): return self.enter_result
    def __exit__(self, *a): return None
`,
  fractions: `
import math as _m
class Fraction:
    __slots__ = ("numerator", "denominator")
    def __init__(self, a=0, b=None):
        if isinstance(a, str):
            s = a.strip()
            if "/" in s:
                x, y = s.split("/")
                a, d = int(x), int(y)
            elif "." in s:
                w, f = s.split(".")
                a, d = int(w + f), 10 ** len(f)
            else: a, d = int(s), 1
        elif isinstance(a, float): a, d = a.as_integer_ratio()
        elif isinstance(a, Fraction): a, d = a.numerator, a.denominator
        else: d = 1
        if b is not None:
            if isinstance(b, Fraction): a, d = a * b.denominator, d * b.numerator
            else: d = d * b
        if d == 0: raise ZeroDivisionError(f"Fraction({a}, 0)")
        g = _m.gcd(a, d)
        if d < 0: g = -g
        self.numerator, self.denominator = a // g, d // g
    def _of(x): return x if isinstance(x, Fraction) else Fraction(x) if isinstance(x, int) else None
    def __repr__(self): return f"Fraction({self.numerator}, {self.denominator})"
    def __str__(self): return str(self.numerator) if self.denominator == 1 else f"{self.numerator}/{self.denominator}"
    def __add__(self, o):
        if isinstance(o, float): return float(self) + o
        o = Fraction._of(o)
        return NotImplemented if o is None else Fraction(self.numerator * o.denominator + o.numerator * self.denominator, self.denominator * o.denominator)
    __radd__ = __add__
    def __neg__(self): return Fraction(-self.numerator, self.denominator)
    def __abs__(self): return Fraction(abs(self.numerator), self.denominator)
    def __sub__(self, o): return float(self) - o if isinstance(o, float) else self + -Fraction(o)
    def __rsub__(self, o): return o - float(self) if isinstance(o, float) else Fraction(o) + -self
    def __mul__(self, o):
        if isinstance(o, float): return float(self) * o
        o = Fraction._of(o)
        return NotImplemented if o is None else Fraction(self.numerator * o.numerator, self.denominator * o.denominator)
    __rmul__ = __mul__
    def __truediv__(self, o): return float(self) / o if isinstance(o, float) else Fraction(self, Fraction(o))
    def __rtruediv__(self, o): return o / float(self) if isinstance(o, float) else Fraction(o) / self
    def __floordiv__(self, o): q = self / o; return q.numerator // q.denominator
    def __mod__(self, o): return self - o * (self // o)
    def __pow__(self, n):
        if n >= 0: return Fraction(self.numerator ** n, self.denominator ** n)
        return Fraction(self.denominator ** -n, self.numerator ** -n)
    def __eq__(self, o):
        if isinstance(o, float): return float(self) == o
        o = Fraction._of(o)
        return NotImplemented if o is None else self.numerator == o.numerator and self.denominator == o.denominator
    def __hash__(self): return hash(self.numerator) if self.denominator == 1 else hash((self.numerator, self.denominator))
    def __lt__(self, o): return float(self) < o if isinstance(o, float) else self.numerator * Fraction(o).denominator < Fraction(o).numerator * self.denominator
    def __gt__(self, o): return float(self) > o if isinstance(o, float) else self.numerator * Fraction(o).denominator > Fraction(o).numerator * self.denominator
    def __le__(self, o): return not self > o
    def __ge__(self, o): return not self < o
    def __float__(self): return self.numerator / self.denominator
    def __int__(self): return self.numerator // self.denominator if self.numerator >= 0 else -(-self.numerator // self.denominator)
    def __floor__(self): return self.numerator // self.denominator
    def __ceil__(self): return -(-self.numerator // self.denominator)
    def __round__(self, n=None):
        if n is None:
            q, r = divmod(self.numerator, self.denominator)
            return q if r * 2 < self.denominator or (r * 2 == self.denominator and q % 2 == 0) else q + 1
        return Fraction(round(self * 10 ** n), 10 ** n)
    def __bool__(self): return self.numerator != 0
    def limit_denominator(self, m=1000000):
        if self.denominator <= m: return Fraction(self)
        p0, q0, p1, q1, n, d = 0, 1, 1, 0, self.numerator, self.denominator
        while True:
            a = n // d
            q2 = q0 + a * q1
            if q2 > m: break
            p0, q0, p1, q1 = p1, q1, p0 + a * p1, q2
            n, d = d, n - a * d
        k = (m - q0) // q1
        x, y = Fraction(p0 + k * p1, q0 + k * q1), Fraction(p1, q1)
        return y if abs(y - self) <= abs(x - self) else x
`,
  statistics: `
import math as _m
from fractions import Fraction as _F
class StatisticsError(ValueError): pass
def _exact(xs): return [_F(x) for x in xs]
def _back(v, xs): return int(v) if v.denominator == 1 and all(isinstance(x, int) for x in xs) else v if any(isinstance(x, _F) for x in xs) else float(v)
def _need(xs, n, m):
    xs = list(xs)
    if len(xs) < n: raise StatisticsError(m)
    return xs
def mean(xs):
    xs = _need(xs, 1, "mean requires at least one data point")
    return _back(sum(_exact(xs), _F(0)) / len(xs), xs)
def fmean(xs, weights=None):
    xs = _need(xs, 1, "fmean requires at least one data point")
    if weights is None: return _m.fsum(xs) / len(xs)
    return _m.fsum(x * w for x, w in zip(xs, weights)) / _m.fsum(weights)
def geometric_mean(xs):
    xs = list(xs)
    return _m.exp(fmean([_m.log(x) for x in xs]))
def harmonic_mean(xs):
    xs = list(xs)
    return _back(len(xs) / sum((1 / x for x in _exact(xs)), _F(0)), xs)
def median(xs):
    xs = sorted(_need(xs, 1, "no median for empty data"))
    n = len(xs)
    return xs[n // 2] if n % 2 else (xs[n // 2 - 1] + xs[n // 2]) / 2
def median_low(xs):
    xs = sorted(xs)
    return xs[(len(xs) - 1) // 2]
def median_high(xs):
    xs = sorted(xs)
    return xs[len(xs) // 2]
def multimode(xs):
    seen = {}
    for x in xs: seen[x] = seen.get(x, 0) + 1
    top = max(seen.values(), default=0)
    return [x for x, n in seen.items() if n == top]
def mode(xs):
    m = multimode(xs)
    if not m: raise StatisticsError("no mode for empty data")
    return m[0]
def _ss(xs):
    e = _exact(xs)
    c = sum(e, _F(0)) / len(e)
    return sum(((x - c) ** 2 for x in e), _F(0))
def variance(xs, xbar=None):
    xs = _need(xs, 2, "variance requires at least two data points")
    return _back(_ss(xs) / (len(xs) - 1), xs)
def pvariance(xs, mu=None):
    xs = _need(xs, 1, "pvariance requires at least one data point")
    return _back(_ss(xs) / len(xs), xs)
def stdev(xs, xbar=None):
    xs = _need(xs, 2, "stdev requires at least two data points")
    return _m.sqrt(float(_ss(xs) / (len(xs) - 1)))
def pstdev(xs, mu=None):
    xs = _need(xs, 1, "pstdev requires at least one data point")
    return _m.sqrt(float(_ss(xs) / len(xs)))
def quantiles(xs, n=4, method="exclusive"):
    xs = sorted(xs)
    m = len(xs) + 1 if method == "exclusive" else len(xs) - 1
    out = []
    for i in range(1, n):
        if method == "exclusive":
            j = min(max(i * m // n, 1), len(xs) - 1)
            d = i * m - j * n
            out.append((xs[j - 1] * (n - d) + xs[j] * d) / n)
        else:
            j, d = divmod(i * m, n)
            out.append((xs[j] * (n - d) + xs[j + 1] * d) / n)
    return out
def correlation(x, y):
    a, b = fmean(x), fmean(y)
    xy = _m.fsum((p - a) * (q - b) for p, q in zip(x, y))
    return xy / _m.sqrt(_m.fsum((p - a) ** 2 for p in x) * _m.fsum((q - b) ** 2 for q in y))
`,
  datetime: `
_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
_MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MINYEAR, MAXYEAR = 1, 9999
def _leap(y): return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)
def _dim(y, m): return 29 if m == 2 and _leap(y) else _DAYS[m - 1]
def _ord(y, m, d):
    p = y - 1
    return p * 365 + p // 4 - p // 100 + p // 400 + sum(_dim(y, k) for k in range(1, m)) + d
def _from(n):
    if not 1 <= n <= 3652059: raise OverflowError("date value out of range")
    y = min(9999, n // 365 + 1)
    while _ord(y, 1, 1) > n: y -= 1
    n -= _ord(y, 1, 1) - 1
    m = 1
    while n > _dim(y, m):
        n -= _dim(y, m)
        m += 1
    return y, m, n
class timedelta:
    def __init__(self, days=0, seconds=0, microseconds=0, milliseconds=0, minutes=0, hours=0, weeks=0):
        us = round((((days + weeks * 7) * 24 + hours) * 60 + minutes) * 60 * 1000000 + seconds * 1000000 + milliseconds * 1000 + microseconds)
        s, self.microseconds = divmod(us, 1000000)
        self.days, self.seconds = divmod(s, 86400)
    def _us(self): return (self.days * 86400 + self.seconds) * 1000000 + self.microseconds
    def total_seconds(self): return self._us() / 1000000
    def __repr__(self):
        p = [f"{n}={getattr(self, n)}" for n in ("days", "seconds", "microseconds") if getattr(self, n)]
        return f"datetime.timedelta({', '.join(p) or '0'})"
    def __str__(self):
        m, s = divmod(self.seconds, 60)
        h, m = divmod(m, 60)
        t = f"{h}:{m:02d}:{s:02d}"
        if self.days: t = f"{self.days} day{'' if abs(self.days) == 1 else 's'}, " + t
        return t + (f".{self.microseconds:06d}" if self.microseconds else "")
    def __add__(self, o): return timedelta(microseconds=self._us() + o._us()) if isinstance(o, timedelta) else NotImplemented
    def __sub__(self, o): return timedelta(microseconds=self._us() - o._us()) if isinstance(o, timedelta) else NotImplemented
    def __neg__(self): return timedelta(microseconds=-self._us())
    def __abs__(self): return timedelta(microseconds=abs(self._us()))
    def __mul__(self, k): return timedelta(microseconds=self._us() * k)
    __rmul__ = __mul__
    def __truediv__(self, o): return self._us() / o._us() if isinstance(o, timedelta) else timedelta(microseconds=self._us() / o)
    def __floordiv__(self, o): return self._us() // o._us() if isinstance(o, timedelta) else timedelta(microseconds=self._us() // o)
    def __mod__(self, o): return timedelta(microseconds=self._us() % o._us())
    def __eq__(self, o): return isinstance(o, timedelta) and self._us() == o._us()
    def __lt__(self, o): return self._us() < o._us()
    def __le__(self, o): return self._us() <= o._us()
    def __gt__(self, o): return self._us() > o._us()
    def __ge__(self, o): return self._us() >= o._us()
    def __hash__(self): return hash(self._us())
    def __bool__(self): return self._us() != 0
def _format(o, f, h=0, mi=0, s=0, us=0):
    out, i = "", 0
    d = _ord(o.year, o.month, o.day)
    wd, yd = (d + 6) % 7, d - _ord(o.year, 1, 1) + 1
    codes = {"Y": f"{o.year:04d}", "m": f"{o.month:02d}", "d": f"{o.day:02d}", "H": f"{h:02d}", "M": f"{mi:02d}", "S": f"{s:02d}", "f": f"{us:06d}", "y": f"{o.year % 100:02d}", "B": _MON[o.month - 1], "b": _MON[o.month - 1][:3], "A": _WEEK[wd], "a": _WEEK[wd][:3], "I": f"{(h % 12) or 12:02d}", "p": "AM" if h < 12 else "PM", "j": f"{yd:03d}", "w": str((wd + 1) % 7), "u": str(wd + 1), "%": "%", "e": f"{o.day:2d}"}
    codes["x"] = f"{codes['m']}/{codes['d']}/{codes['y']}"
    codes["X"] = f"{codes['H']}:{codes['M']}:{codes['S']}"
    codes["D"], codes["F"], codes["T"] = codes["x"], f"{codes['Y']}-{codes['m']}-{codes['d']}", codes["X"]
    codes["c"] = f"{codes['a']} {codes['b']} {codes['e']} {codes['X']} {codes['Y']}"
    while i < len(f):
        if f[i] == "%" and i + 1 < len(f):
            out += codes.get(f[i + 1], "%" + f[i + 1])
            i += 2
        else:
            out += f[i]
            i += 1
    return out
class date:
    def __init__(self, year, month, day):
        if not 1 <= year <= 9999: raise ValueError(f"year {year} is out of range")
        if not 1 <= month <= 12: raise ValueError("month must be in 1..12")
        if not 1 <= day <= _dim(year, month): raise ValueError("day is out of range for month")
        self.year, self.month, self.day = year, month, day
    @classmethod
    def today(cls): return cls.fromordinal(719163 + int(_now() // 86400))
    @classmethod
    def fromordinal(cls, n): return cls(*_from(n))
    @classmethod
    def fromisoformat(cls, s):
        try:
            y, m, d = s.split("-")
            if len(y) != 4 or len(m) != 2 or len(d) != 2: raise ValueError
            return cls(int(y), int(m), int(d))
        except ValueError as e:
            if str(e) and "out of range" in str(e) or "must be" in str(e): raise
        raise ValueError(f"Invalid isoformat string: {s!r}")
    def toordinal(self): return _ord(self.year, self.month, self.day)
    def weekday(self): return (date.toordinal(self) + 6) % 7
    def isoweekday(self): return self.weekday() + 1
    def isoformat(self): return f"{self.year:04d}-{self.month:02d}-{self.day:02d}"
    def strftime(self, f): return _format(self, f)
    def __format__(self, f): return self.strftime(f) if f else str(self)
    def ctime(self): return self.strftime("%a %b %e 00:00:00 %Y")
    def replace(self, year=None, month=None, day=None): return date(year or self.year, month or self.month, day or self.day)
    def __str__(self): return self.isoformat()
    def __repr__(self): return f"datetime.date({self.year}, {self.month}, {self.day})"
    def _key(self): return (self.year, self.month, self.day)
    def __add__(self, o): return date.fromordinal(self.toordinal() + o.days) if isinstance(o, timedelta) else NotImplemented
    __radd__ = __add__
    def __sub__(self, o):
        if isinstance(o, timedelta): return date.fromordinal(self.toordinal() - o.days)
        return timedelta(self.toordinal() - o.toordinal()) if isinstance(o, date) else NotImplemented
    def __eq__(self, o): return type(self) is type(o) and self._key() == o._key()
    def __lt__(self, o): return self._key() < o._key() if type(self) is type(o) else NotImplemented
    def __le__(self, o): return self._key() <= o._key() if type(self) is type(o) else NotImplemented
    def __gt__(self, o): return self._key() > o._key() if type(self) is type(o) else NotImplemented
    def __ge__(self, o): return self._key() >= o._key() if type(self) is type(o) else NotImplemented
    def __hash__(self): return hash(self._key())
class time:
    def __init__(self, hour=0, minute=0, second=0, microsecond=0):
        if not 0 <= hour <= 23: raise ValueError("hour must be in 0..23")
        if not 0 <= minute <= 59: raise ValueError("minute must be in 0..59")
        if not 0 <= second <= 59: raise ValueError("second must be in 0..59")
        self.hour, self.minute, self.second, self.microsecond = hour, minute, second, microsecond
    def isoformat(self): return f"{self.hour:02d}:{self.minute:02d}:{self.second:02d}" + (f".{self.microsecond:06d}" if self.microsecond else "")
    def __str__(self): return self.isoformat()
    def __repr__(self): return f"datetime.time({self.hour}, {self.minute}" + (f", {self.second}" if self.second or self.microsecond else "") + (f", {self.microsecond}" if self.microsecond else "") + ")"
    def strftime(self, f): return _format(date(1900, 1, 1), f, self.hour, self.minute, self.second, self.microsecond)
    def _key(self): return (self.hour, self.minute, self.second, self.microsecond)
    def __eq__(self, o): return isinstance(o, time) and self._key() == o._key()
    def __lt__(self, o): return self._key() < o._key()
    def __gt__(self, o): return self._key() > o._key()
    def __hash__(self): return hash(self._key())
class datetime(date):
    def __init__(self, year, month, day, hour=0, minute=0, second=0, microsecond=0):
        super().__init__(year, month, day)
        time(hour, minute, second)
        self.hour, self.minute, self.second, self.microsecond = hour, minute, second, microsecond
    @classmethod
    def now(cls, tz=None): return cls.fromtimestamp(_now())
    @classmethod
    def today(cls): return cls.now()
    @classmethod
    def fromtimestamp(cls, t): return cls(1970, 1, 1) + timedelta(microseconds=round(t * 1000000))
    @classmethod
    def combine(cls, d, t): return cls(d.year, d.month, d.day, t.hour, t.minute, t.second, t.microsecond)
    @classmethod
    def fromisoformat(cls, s):
        d, t = date.fromisoformat(s[:10]), s[11:].split(":") if len(s) > 10 else []
        sec, us = (t[2].split(".") + ["0"])[:2] if len(t) > 2 else ("0", "0")
        return cls(d.year, d.month, d.day, int(t[0]) if t else 0, int(t[1]) if len(t) > 1 else 0, int(sec), int(us.ljust(6, "0")))
    @classmethod
    def strptime(cls, s, f):
        v, i, k = {"Y": 1900, "m": 1, "d": 1, "H": 0, "M": 0, "S": 0, "f": 0}, 0, 0
        pm = None
        bad = ValueError(f"time data {s!r} does not match format {f!r}")
        while k < len(f):
            if f[k] != "%":
                if i >= len(s) or s[i] != f[k]: raise bad
                i += 1
                k += 1
                continue
            c = f[k + 1]
            k += 2
            if c in "Bb":
                hit = [n for n, name in enumerate(_MON) if s[i:].lower().startswith((name if c == "B" else name[:3]).lower())]
                if not hit: raise bad
                v["m"] = hit[0] + 1
                i += len(_MON[hit[0]]) if c == "B" else 3
            elif c in "Aa":
                hit = [name for name in _WEEK if s[i:].lower().startswith((name if c == "A" else name[:3]).lower())]
                if not hit: raise bad
                i += len(hit[0]) if c == "A" else 3
            elif c == "p":
                pm = s[i:i + 2].upper()
                i += 2
            else:
                j = i
                while j < len(s) and s[j].isdigit() and j - i < {"Y": 4, "f": 6}.get(c, 2): j += 1
                if j == i: raise bad
                n = int(s[i:j].ljust(6, "0")) if c == "f" else int(s[i:j])
                if c == "y": v["Y"] = n + (2000 if n < 69 else 1900)
                else: v["H" if c == "I" else c] = n
                i = j
        if i < len(s): raise ValueError(f"unconverted data remains: {s[i:]}")
        if pm: v["H"] = v["H"] % 12 + (12 if pm == "PM" else 0)
        return cls(v["Y"], v["m"], v["d"], v["H"], v["M"], v["S"], v["f"])
    def date(self): return date(self.year, self.month, self.day)
    def time(self): return time(self.hour, self.minute, self.second, self.microsecond)
    def timestamp(self): return (self - datetime(1970, 1, 1)).total_seconds()
    def isoformat(self, sep="T"): return f"{self.year:04d}-{self.month:02d}-{self.day:02d}{sep}" + self.time().isoformat()
    def strftime(self, f): return _format(self, f, self.hour, self.minute, self.second, self.microsecond)
    def replace(self, **k):
        n = {a: getattr(self, a) for a in ("year", "month", "day", "hour", "minute", "second", "microsecond")}
        n.update(k)
        return datetime(**n)
    def __str__(self): return self.isoformat(" ")
    def __repr__(self): return f"datetime.datetime({self.year}, {self.month}, {self.day}, {self.hour}, {self.minute}" + (f", {self.second}" if self.second or self.microsecond else "") + (f", {self.microsecond}" if self.microsecond else "") + ")"
    def _key(self): return (self.year, self.month, self.day, self.hour, self.minute, self.second, self.microsecond)
    def _delta(self): return timedelta(date.toordinal(self), self.hour * 3600 + self.minute * 60 + self.second, self.microsecond)
    def __add__(self, o):
        if not isinstance(o, timedelta): return NotImplemented
        t = self._delta() + o
        y, m, d = _from(t.days)
        return datetime(y, m, d, t.seconds // 3600, t.seconds // 60 % 60, t.seconds % 60, t.microseconds)
    __radd__ = __add__
    def __sub__(self, o): return self + -o if isinstance(o, timedelta) else self._delta() - o._delta()
`,
  csv: `
QUOTE_MINIMAL, QUOTE_ALL = 0, 1
class Error(Exception): pass
def reader(lines, delimiter=",", quotechar='"'):
    row, cur, quoted, busy = [], "", False, False
    for line in lines:
        if not busy: row, cur = [], ""
        line = line.rstrip("\\r\\n") + ("\\n" if False else "")
        i = 0
        while i < len(line):
            c = line[i]
            if quoted:
                if c == quotechar and line[i + 1:i + 2] == quotechar:
                    cur += quotechar
                    i += 1
                elif c == quotechar: quoted = False
                else: cur += c
            elif c == quotechar and not cur: quoted = True
            elif c == delimiter:
                row.append(cur)
                cur = ""
            else: cur += c
            i += 1
        busy = quoted
        if quoted: cur += "\\n"
        else: yield row + [cur] if row or cur or line else []
class writer:
    def __init__(self, file, delimiter=",", quotechar='"', quoting=0, lineterminator="\\r\\n"):
        self.file, self.d, self.q, self.all, self.end = file, delimiter, quotechar, quoting == 1, lineterminator
    def _cell(self, v):
        s = "" if v is None else str(v)
        return self.q + s.replace(self.q, self.q * 2) + self.q if self.all or any(c in s for c in (self.d, self.q, "\\n", "\\r")) else s
    def writerow(self, row): return self.file.write(self.d.join(self._cell(v) for v in row) + self.end)
    def writerows(self, rows):
        for r in rows: self.writerow(r)
class DictReader:
    def __init__(self, lines, fieldnames=None, **k):
        self._r = reader(lines, **k)
        self._names = fieldnames
    @property
    def fieldnames(self):
        if self._names is None: self._names = next(self._r, None)
        return self._names
    def __iter__(self): return self
    def __next__(self):
        names, row = self.fieldnames, next(self._r)
        while not row: row = next(self._r)
        d = dict(zip(names, row))
        for n in names[len(row):]: d[n] = None
        if len(row) > len(names): d[None] = row[len(names):]
        return d
class DictWriter:
    def __init__(self, file, fieldnames, **k): self.fieldnames, self._w = fieldnames, writer(file, **k)
    def writeheader(self): return self._w.writerow(self.fieldnames)
    def writerow(self, d):
        extra = [k for k in d if k not in self.fieldnames]
        if extra: raise ValueError("dict contains fields not in fieldnames: " + ", ".join(repr(x) for x in extra))
        return self._w.writerow([d.get(n, "") for n in self.fieldnames])
    def writerows(self, rows):
        for r in rows: self.writerow(r)
`,
  textwrap: `
def wrap(text, width=70, initial_indent="", subsequent_indent=""):
    out, cur = [], initial_indent
    fresh = True
    for w in text.split():
        while len(w) > width - len(subsequent_indent) and fresh:
            out.append(cur + w[:width - len(cur)])
            w, cur = w[width - len(cur):], subsequent_indent
        if fresh: cur, fresh = cur + w, False
        elif len(cur) + 1 + len(w) <= width: cur += " " + w
        else:
            out.append(cur)
            cur = subsequent_indent + w
    if not fresh: out.append(cur)
    return out
def fill(text, width=70, **k): return "\\n".join(wrap(text, width, **k))
def shorten(text, width, placeholder=" [...]"):
    words, out = text.split(), ""
    if len(" ".join(words)) <= width: return " ".join(words)
    for w in words:
        n = out + (" " if out else "") + w
        if len(n) + len(placeholder) > width: break
        out = n
    return out + placeholder if out else placeholder.strip()
def dedent(text):
    lines = text.split("\\n")
    w = min((len(l) - len(l.lstrip()) for l in lines if l.strip()), default=0)
    return "\\n".join(l[w:] if l.strip() else "" for l in lines)
def indent(text, prefix): return "".join(prefix + l if l.strip() else l for l in text.splitlines(True))
`,
  // Files live in memory and disappear when the run ends.
  _files: `
class _File:
    def __init__(self, name, mode):
        kind = mode.replace("t", "")
        if "b" in kind: raise ValueError("only text files are available here")
        if kind.replace("+", "") not in ("r", "w", "a", "x"): raise ValueError(f"invalid mode: {mode!r}")
        if kind[0] == "r" and name not in _fs: raise FileNotFoundError(f"[Errno 2] No such file or directory: {name!r}")
        if kind[0] == "x" and name in _fs: raise FileExistsError(f"[Errno 17] File exists: {name!r}")
        if kind[0] in "wx": _fs[name] = ""
        elif name not in _fs: _fs[name] = ""
        self.name, self.mode, self.closed, self._at = name, mode, False, 0
        self._r, self._w = kind[0] == "r" or "+" in kind, kind[0] != "r" or "+" in kind
    def _ok(self, right, what):
        if self.closed: raise ValueError("I/O operation on closed file.")
        if not right: raise OSError(f"not {what}")
    def read(self, n=-1):
        self._ok(self._r, "readable")
        t = _fs[self.name][self._at:]
        if n is not None and n >= 0: t = t[:n]
        self._at += len(t)
        return t
    def readline(self):
        self._ok(self._r, "readable")
        t = _fs[self.name][self._at:]
        k = t.find("\\n")
        t = t if k < 0 else t[:k + 1]
        self._at += len(t)
        return t
    def readlines(self): return list(self)
    def __iter__(self): return self
    def __next__(self):
        t = self.readline()
        if not t: raise StopIteration
        return t
    def write(self, s):
        self._ok(self._w, "writable")
        if not isinstance(s, str): raise TypeError(f"write() argument must be str, not {type(s).__name__}")
        _fs[self.name] += s
        return len(s)
    def writelines(self, xs):
        for x in xs: self.write(x)
    def seek(self, n, _=0): self._at = n
    def tell(self): return self._at
    def flush(self): pass
    def close(self): self.closed = True
    def __enter__(self): return self
    def __exit__(self, *a): self.close()
def open(file, mode="r", *a, **k): return _File(file, mode)
`,
}
