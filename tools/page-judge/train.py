"""
Trains the small model that tells from a page's words whether it is an adult page (PageJudge.java reads the result).

What it learns from: Common Crawl's text of ordinary web pages (WET files: words only, no pictures). A page counts as adult when its site is on
the adult list this project publishes (release "blocklists", adult.bin); a page the first model takes for adult although its site is not on the
list is checked with Cloudflare's family filter, and counts as adult when that closes it. Everything else is an ordinary page.

Result: page-judge.bin = "MDPJ", version 1, log2 of the number of slots, the bias and the scale (floats), then one signed byte per slot.
A page's score is bias + scale * sum(weight of every different feature) / sqrt(number of different features); how certain = 1 / (1 + e^-score).

The words are cut up and numbered exactly as PageJudge.java does it (features() here, words() there). Run by .github/workflows/page-judge.yml.
"""
import concurrent.futures as cf, gzip, hashlib, io, json, math, os, random, re, struct, sys, time, unicodedata, urllib.parse, urllib.request
import numpy as np
from scipy import sparse
from sklearn.linear_model import LogisticRegression

BITS = 18
SLOTS = 1 << BITS
MOST = 600  # words of a page that count
random.seed(7)
np.random.seed(7)

# ---------- words -> slots (the same as in PageJudge.java) ----------

def fnv(s):
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return (h ^ (h >> 15)) & (SLOTS - 1)

KIND = {}
def part(ch):
    k = KIND.get(ch)
    if k is None:
        c = unicodedata.category(ch)
        k = KIND[ch] = c[0] in "LM" or c == "Nd"
    return k

def joined(o):  # writing without spaces between words: cut into pairs of letters
    return 0x0E00 <= o <= 0x0EFF or 0x1780 <= o <= 0x17FF or 0x1000 <= o <= 0x109F or 0x3040 <= o <= 0x30FF or 0x3400 <= o <= 0x9FFF or 0xF900 <= o <= 0xFAFF

def words(text, most):
    out, cur = [], []
    def end():
        if not cur:
            return
        w = "".join(cur)
        cur.clear()
        if any(joined(ord(c)) for c in w):
            if len(w) == 1:
                out.append(w)
            else:
                out.extend(w[i:i + 2] for i in range(min(len(w) - 1, 200)))
        elif not w.isdigit() or w == "18":
            out.append(w[:24])
    for ch in text.lower():
        if part(ch):
            cur.append(ch)
        elif cur:
            end()
            if len(out) >= most:
                return out[:most]
    end()
    return out[:most]

def features(title, text, most=MOST):
    s = set()
    for w in words(title, 30):
        s.add(fnv("t|" + w))
    ws = words(title, 30) + words(text, most)
    ws = ws[:most]
    for i, w in enumerate(ws):
        s.add(fnv(w))
        if i:
            s.add(fnv(ws[i - 1] + " " + w))
    return s

# ---------- the lists ----------

class Hashes:
    def __init__(self, data):
        assert data[:4] == b"MDB1"
        n = struct.unpack(">I", data[4:8])[0]
        self.v = np.frombuffer(data, dtype=">u8", offset=8, count=n).astype(np.uint64)
    def has(self, host):
        h = host[4:] if host.startswith("www.") else host
        while "." in h:
            x = np.uint64(int.from_bytes(hashlib.sha256(h.encode()).digest()[:8], "big"))
            i = np.searchsorted(self.v, x)
            if i < len(self.v) and self.v[i] == x:
                return True
            h = h.split(".", 1)[1]
        return False

def get(url, tries=5):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "page-judge-trainer"}), timeout=120)
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))

def family_closes(host):  # adult or harmful
    for i in range(4):
        try:
            q = urllib.request.Request("https://family.cloudflare-dns.com/dns-query?type=A&name=" + urllib.parse.quote(host), headers={"accept": "application/dns-json"})
            a = json.load(urllib.request.urlopen(q, timeout=20)).get("Answer") or []
            return any(x.get("data") == "0.0.0.0" for x in a)
        except Exception:
            time.sleep(1 + i)
    return False

def harmful(host):
    try:
        q = urllib.request.Request("https://security.cloudflare-dns.com/dns-query?type=A&name=" + urllib.parse.quote(host), headers={"accept": "application/dns-json"})
        a = json.load(urllib.request.urlopen(q, timeout=20)).get("Answer") or []
        return any(x.get("data") == "0.0.0.0" for x in a)
    except Exception:
        return False

# ---------- one file of the archive ----------

HARD = re.compile(r"\b(sex|sexy|sexual|porn|nude|naked|erotic|escort|xxx|adult|breast|lingerie|bikini|penis|vagina|gay|lesbian|orgasm|condom|fetish)\b", re.I)

def one_file(job):
    path, seed, keep = job
    rnd = random.Random(seed)
    adult = Hashes(open("adult.bin", "rb").read())
    rows, seen = [], {}
    pages = 0
    f = gzip.GzipFile(fileobj=io.BufferedReader(get("https://data.commoncrawl.org/" + path), 1 << 20))
    url, size = None, 0
    try:
        while True:
            line = f.readline()
            if not line:
                break
            if line.startswith(b"WARC-Target-URI:"):
                url = line.split(b":", 1)[1].strip().decode("utf-8", "replace")
            elif line.startswith(b"Content-Length:"):
                size = int(line.split(b":", 1)[1])
            elif line in (b"\r\n", b"\n") and size:
                body = f.read(size)
                size = 0
                u, url = url, None
                if not u:
                    continue
                pages += 1
                host = (urllib.parse.urlsplit(u).hostname or "").lower()
                if not host or host.replace(".", "").isdigit():
                    continue
                is_adult = adult.has(host)
                text = body[:60000].decode("utf-8", "replace")
                p = 1.0 if is_adult else keep * 6 if HARD.search(text) else keep
                if rnd.random() > p:
                    continue
                if seen.get(host, 0) >= (8 if is_adult else 4):  # many sites, not many pages of one
                    continue
                seen[host] = seen.get(host, 0) + 1
                title, _, rest = text.partition("\n")
                if len(text) < 80:
                    continue
                rows.append((host, int(is_adult), np.fromiter(features(title[:300], rest), dtype=np.int32)))
                if rnd.random() < 0.35:  # many pages say little before their scripts have run: learn from the first words alone as well
                    rows.append((host, int(is_adult), np.fromiter(features(title[:300], rest, 45), dtype=np.int32)))
    except (EOFError, OSError) as e:
        print("cut short", path[-40:], e, flush=True)
    return pages, rows

def matrix(rows):
    ptr = np.cumsum([0] + [len(r[2]) for r in rows])
    idx = np.concatenate([r[2] for r in rows]) if rows else np.zeros(0, np.int32)
    val = np.concatenate([np.full(len(r[2]), 1 / math.sqrt(max(1, len(r[2]))), np.float32) for r in rows])
    return sparse.csr_matrix((val, idx, ptr), shape=(len(rows), SLOTS))

def side(host):  # by site, so no site is both learned from and tested on
    h = host[4:] if host.startswith("www.") else host
    d = ".".join(h.split(".")[-2:])
    return int(hashlib.md5(d.encode()).hexdigest(), 16) % 5 == 0

def main():
    crawl, files, keep = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
    paths = gzip.decompress(get(f"https://data.commoncrawl.org/crawl-data/{crawl}/wet.paths.gz").read()).decode().split()
    random.shuffle(paths)
    jobs = [(p, i, keep) for i, p in enumerate(paths[:files])]
    rows, pages, t = [], 0, time.time()
    with cf.ProcessPoolExecutor(max_workers=os.cpu_count()) as ex:
        for f in cf.as_completed([ex.submit(one_file, j) for j in jobs]):
            try:
                n, r = f.result()
            except Exception as e:
                print("file failed:", e, flush=True)
                continue
            pages += n
            rows += r
            print(f"{time.time()-t:.0f}s pages {pages} kept {len(rows)} adult {sum(x[1] for x in rows)}", flush=True)
    random.shuffle(rows)
    X = matrix(rows)
    hosts = [r[0] for r in rows]
    y = np.array([r[1] for r in rows])
    test = np.array([side(h) for h in hosts])
    print("rows", X.shape, "adult", y.sum(), "test", test.sum(), flush=True)

    checked = {}
    def learn(c=8.0):
        w = np.where(y[~test] == 1, 1.0, 1.0)
        m = LogisticRegression(C=c, solver="liblinear", max_iter=200, class_weight={0: 1.0, 1: 1.0})
        m.fit(X[~test], y[~test], sample_weight=w)
        return m
    for turn in range(3):
        m = learn()
        s = m.decision_function(X)
        # ordinary by the list, adult by the words: ask the family filter which of the two is right. And the other way round.
        ask = sorted({hosts[i] for i in np.where((y == 0) & (s > -1.5))[0]} - set(checked))[:9000]
        odd = sorted({hosts[i] for i in np.where((y == 1) & (s < -1.0))[0]} - set(checked))[:6000]
        with cf.ThreadPoolExecutor(24) as ex:
            for h, a in zip(ask + odd, ex.map(family_closes, ask + odd)):
                checked[h] = a
        bad = [h for h in ask if checked[h]]
        with cf.ThreadPoolExecutor(24) as ex:
            for h, a in zip(bad, ex.map(harmful, bad)):
                if a:
                    checked[h] = None  # closed for being harmful: says nothing about adult
        new = np.array([1 if checked.get(h) is True else 0 if checked.get(h) is False and l == 1 else l for h, l in zip(hosts, y)])
        drop = np.array([checked.get(h, 0) is None for h in hosts])
        print(f"turn {turn}: asked {len(ask)}+{len(odd)}, relabelled {(new != y).sum()}, left out {drop.sum()}", flush=True)
        y = new
        if drop.any():
            keepers = ~drop
            X, y, test = X[keepers], y[keepers], test[keepers]
            hosts = [h for h, k in zip(hosts, keepers) if k]
    # What still looks adult after that, on sites no list and no family filter closes, is mostly escorts, sex shops and the like: neither the one nor the other
    # to learn from. (Judged by a model that did not learn from that page: each half is looked at by the other half's.)
    half = np.array([int(hashlib.md5(h.encode()).hexdigest(), 16) % 2 for h in hosts])
    s = np.zeros(len(hosts))
    for k in (0, 1):
        m = LogisticRegression(C=8.0, solver="liblinear", max_iter=200).fit(X[(half != k) & ~test], y[(half != k) & ~test])
        s[half == k] = m.decision_function(X[half == k])
    unclear = (y == 0) & (s > 1.0) & ~test
    print("unclear, not learned from:", unclear.sum(), flush=True)
    X, y, test = X[~unclear], y[~unclear], test[~unclear]
    hosts = [h for h, u in zip(hosts, unclear) if not u]
    m = learn()
    w = m.coef_[0]
    scale = float(np.abs(w).max() / 127)
    q = np.clip(np.round(w / scale), -127, 127).astype(np.int8)
    bias = float(m.intercept_[0])
    with open("page-judge.bin", "wb") as f:
        f.write(b"MDPJ" + bytes([1, BITS]) + struct.pack(">ff", bias, scale) + q.tobytes())
    s = X[test] @ (q.astype(np.float64) * scale) + bias
    p = 1 / (1 + np.exp(-s))
    yt = y[test]
    ht = [h for h, k in zip(hosts, test) if k]
    # ordinary pages were thinned out: each stands for 1/keep of them (hard ones for less); so this is the share among what was kept, the hard way
    rep = {"pages": pages, "rows": int(X.shape[0]), "adult_rows": int(y.sum()), "test_rows": int(test.sum()), "test_adult": int(yt.sum()), "bias": bias, "scale": scale, "nonzero": int((q != 0).sum())}
    for lim in (0.5, 0.7, 0.8, 0.9, 0.95, 0.98, 0.99, 0.995):
        hit = p >= lim
        rep[str(lim)] = {"found": round(float((hit & (yt == 1)).sum() / max(1, yt.sum())), 4), "wrong": int((hit & (yt == 0)).sum()), "of_ordinary": int((yt == 0).sum()), "wrong_sites": len({ht[i] for i in np.where(hit & (yt == 0))[0]})}
    # what it still gets wrong, with the family filter's word on it: ordinary sites only (nothing adult is written down)
    wrong = sorted({(ht[i], round(float(p[i]), 3)) for i in np.where((p >= 0.8) & (yt == 0))[0]}, key=lambda x: -x[1])[:400]
    fine = [w0 for w0 in wrong if checked.get(w0[0]) is not True and not family_closes(w0[0])]
    rep["ordinary_sites_taken_for_adult"] = fine[:250]
    json.dump(rep, open("report.json", "w"), indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k != "ordinary_sites_taken_for_adult"}, indent=1))
    # a few made-up pages, to compare with PageJudge.java word for word
    cases = [("Cooking with Grandma", "Easy chicken soup. Chop 2 onions, 18 carrots and simmer for 40 minutes."), ("Größe & Maß – Übersicht", "Die Tabelle zeigt die Größen für Männer und Frauen."), ("東京の天気", "今日は晴れ、明日は雨でしょう。"), ("สวัสดี", "วันนี้อากาศดีมาก"), ("Шахматы для детей", "Уроки шахмат онлайн, 5 класс")]
    out = []
    for ti, te in cases:
        fs = sorted(features(ti, te))
        z = sum(int(q[i]) for i in fs) * scale / math.sqrt(len(fs)) + bias
        out.append({"title": ti, "text": te, "n": len(fs), "sum": sum(fs), "score": z})
    json.dump(out, open("cases.json", "w"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()