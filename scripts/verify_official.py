#!/usr/bin/env python3
"""掲載中の制度を公式ページと照合するための「証拠」を集める。

判定はしない。公式ページを取得し、締切・期間・金額に関わる文の断片を保存する。
人がこの断片を読み、掲載内容と一致するかを判断する。

使い方:
  python3 scripts/verify_official.py --random 120 [--seed 20261220] [--hard 60]
  python3 scripts/verify_official.py --links-all
出力:
  data/verify/sample.json  抽出した制度ごとの証拠
  data/verify/links.json   全公式リンクの死活
標準ライブラリだけを使う。
"""
import argparse
import concurrent.futures as cf
import datetime as dt
import html
import json
import random
import re
import socket
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "verify"
FILES = ["crawled", "local", "programs", "jgrants", "mhlw"]
UA = "hojokin-navi/1.0 (+https://hojokin-mu.vercel.app)"
ALWAYS = ["local-sapporo-taishin", "local-yokohama-dannetsu", "local-sendai-kekkon"]
MAX_BYTES = 3 * 1024 * 1024

DATE_RE = re.compile(
    r"申請期間|受付期間|募集期間|申請期限|締切|締め切り|受付期限|受付終了|終了しました|予算|再開|延長|追加募集"
    r"|令和\s*\d+\s*年度|\d{4}年\s*\d{1,2}月\s*\d{1,2}日|令和\s*(?:\d+|元)\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日"
)
AMOUNT_RE = re.compile(r"上限|限度額|補助率|万円")
HARD_NAME_RE = re.compile(r"受付終了|終了|再開|延長|追加募集|二次")
OLD_FY_RE = re.compile(r"令和\s*([0-9０-９]+)\s*年度")

# ---------------------------------------------------------------- HTTP

_host_lock = threading.Lock()
_host_next = {}  # host -> 次に送ってよい時刻
_host_locks = {}
_robots = {}
_robots_lock = threading.Lock()
SSL_CTX = ssl.create_default_context()


def _wait_host(host, delay):
    with _host_lock:
        lock = _host_locks.setdefault(host, threading.Lock())
    lock.acquire()
    try:
        now = time.monotonic()
        t = _host_next.get(host, 0)
        if t > now:
            time.sleep(t - now)
        _host_next[host] = time.monotonic() + delay
    finally:
        lock.release()


def _open(url, method="GET", timeout=20):
    req = urllib.request.Request(url, method=method, headers={
        "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "ja"})
    return urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX)


def robots_ok(url, delay, timeout):
    p = urllib.parse.urlsplit(url)
    base = f"{p.scheme}://{p.netloc}"
    with _robots_lock:
        rp = _robots.get(base)
    if rp is None:
        rp = urllib.robotparser.RobotFileParser()
        try:
            _wait_host(p.netloc, delay)
            with _open(base + "/robots.txt", timeout=timeout) as r:
                rp.parse(r.read(200_000).decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            # 401/403 は全面禁止、それ以外（404 など）は許可とみなす（robotparser と同じ扱い）
            rp.parse(["User-agent: *", "Disallow: /"] if e.code in (401, 403) else [])
        except Exception:
            rp.parse([])
        with _robots_lock:
            _robots[base] = rp
    return rp.can_fetch(UA, url)


def classify(exc):
    if isinstance(exc, urllib.error.HTTPError):
        return f"http_{exc.code}"
    r = getattr(exc, "reason", exc)
    if isinstance(r, socket.gaierror):
        return "dns"
    if isinstance(r, (socket.timeout, TimeoutError)) or "timed out" in str(r):
        return "timeout"
    if isinstance(r, ssl.SSLError) or "SSL" in str(r) or "CERTIFICATE" in str(r):
        return "ssl"
    if isinstance(r, ConnectionRefusedError):
        return "refused"
    if isinstance(r, ConnectionResetError):
        return "reset"
    return "other:" + type(r).__name__


def fetch(url, delay=1.0, timeout=20, method="GET", max_bytes=MAX_BYTES):
    """戻り値: dict(http, finalUrl, ctype, body(bytes|None), error)"""
    res = {"http": None, "finalUrl": None, "ctype": None, "body": None, "error": None}
    try:
        if not robots_ok(url, delay, timeout):
            res["error"] = "robots_disallow"
            return res
        _wait_host(urllib.parse.urlsplit(url).netloc, delay)
        with _open(url, method=method, timeout=timeout) as r:
            res["http"] = r.status
            res["finalUrl"] = r.geturl()
            res["ctype"] = r.headers.get("Content-Type", "")
            if method == "GET":
                res["body"] = r.read(max_bytes)
    except urllib.error.HTTPError as e:
        res["http"] = e.code
        res["finalUrl"] = e.geturl() if hasattr(e, "geturl") else url
        res["error"] = classify(e)
    except Exception as e:  # noqa: BLE001
        res["error"] = classify(e)
    return res

# ---------------------------------------------------------------- HTML


class TextParser(HTMLParser):
    BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6",
             "section", "article", "dt", "dd", "table", "ul", "ol", "header", "footer"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.parts = []
        self.title = ""
        self.in_title = False
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "template"):
            self.skip += 1
        elif tag == "title":
            self.in_title = True
        elif tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []
        if tag in self.BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "template"):
            self.skip = max(0, self.skip - 1)
        elif tag == "title":
            self.in_title = False
        elif tag in ("td", "th") and self.cell is not None and self.row is not None:
            self.row.append(norm("".join(self.cell)))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if self.cell is not None:
                self.row.append(norm("".join(self.cell)))
                self.cell = None
            if any(self.row):
                self.rows.append(" | ".join(c for c in self.row if c))
            self.row = None
        if tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if self.skip:
            return
        if self.in_title:
            self.title += data
            return
        self.parts.append(data)
        if self.cell is not None:
            self.cell.append(data)


def norm(s):
    return re.sub(r"[ \t\u3000\xa0]+", " ", s).strip()


def decode(body, ctype):
    m = re.search(r"charset=([\w-]+)", ctype or "", re.I)
    enc = m.group(1) if m else None
    if not enc:
        m = re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", body[:4000], re.I)
        enc = m.group(1).decode("ascii", "ignore") if m else None
    for e in [enc, "utf-8", "cp932", "euc-jp"]:
        if not e:
            continue
        try:
            return body.decode(e)
        except (LookupError, UnicodeDecodeError):
            continue
    return body.decode("utf-8", "replace")


def snippets(text, rx, limit, width=200):
    out, seen, last_end = [], set(), -1
    for m in rx.finditer(text):
        if m.start() < last_end:
            continue
        half = (width - len(m.group(0))) // 2
        a, b = max(0, m.start() - half), min(len(text), m.end() + half)
        s = norm(text[a:b].replace("\n", " / "))
        last_end = b
        if s and s not in seen:
            seen.add(s)
            out.append(s[:width])
        if len(out) >= limit:
            break
    return out


def extract(body, ctype):
    if b"%PDF" in body[:1024] or "pdf" in (ctype or "").lower():
        return {"title": None, "dateSnippets": [], "amountSnippets": [], "note": "pdf_not_parsed"}
    p = TextParser()
    try:
        p.feed(decode(body, ctype))
        p.close()
    except Exception:  # noqa: BLE001
        pass
    text = re.sub(r"\n\s*\n+", "\n", "".join(p.parts))
    rows = [r[:200] for r in p.rows if DATE_RE.search(r)]
    rows = list(dict.fromkeys(rows))[:7]
    dates = ["[表] " + r for r in rows]
    dates += [s for s in snippets(text, DATE_RE, 15) if s not in rows][: 15 - len(dates)]
    pdfs = []
    for m in re.finditer(r"href=[\"']([^\"']+\.pdf)[\"'][^>]*>(.*?)</a>", decode(body, ctype), re.I | re.S):
        label = norm(html.unescape(re.sub(r"<[^>]+>", "", m.group(2))))[:80]
        if DATE_RE.search(label) or re.search(r"募集|要綱|要領|案内|手引", label):
            pdfs.append({"href": m.group(1), "label": label})
    return {"title": norm(html.unescape(p.title))[:200] or None,
            "dateSnippets": dates[:15],
            "amountSnippets": snippets(text, AMOUNT_RE, 5),
            "pdfLinks": pdfs[:5]}

# ---------------------------------------------------------------- 抽出


def load_all():
    items = []
    for f in FILES:
        path = DATA / f"{f}.json"
        if not path.exists():
            continue
        d = json.loads(path.read_text("utf-8"))
        if isinstance(d, dict):
            d = next((v for v in d.values() if isinstance(v, list)), [])
        for x in d:
            if isinstance(x, dict) and x.get("id"):
                items.append((f, x))
    return items


def to_int(s):
    return int(s.translate(str.maketrans("０１２３４５６７８９", "0123456789")))


def is_hard(x):
    if not x.get("deadline"):
        return True
    if HARD_NAME_RE.search((x.get("name") or "") + (x.get("summary") or "")):
        return True
    m = OLD_FY_RE.search(x.get("name") or "")
    return bool(m and to_int(m.group(1)) < 8)


def choose(items, n_random, n_hard, seed):
    rng = random.Random(seed)
    with_url = [(f, x) for f, x in items if x.get("officialUrl")]
    picked, why = {}, {}

    def add(f, x, reason):
        k = x["id"]
        if k not in picked:
            picked[k] = (f, x)
            why[k] = []
        if reason not in why[k]:
            why[k].append(reason)

    by_id = {x["id"]: (f, x) for f, x in items}
    for i in ALWAYS:
        if i in by_id:
            add(*by_id[i], "always")
    for f, x in items:  # 手入力データは全件
        if f in ("local", "programs"):
            add(f, x, "curated")
    hard = [(f, x) for f, x in with_url if f not in ("local", "programs") and is_hard(x)]
    for f, x in rng.sample(hard, min(n_hard, len(hard))):
        add(f, x, "hard")
    for f, x in rng.sample(with_url, min(n_random, len(with_url))):
        add(f, x, "random")
    return [(f, x, why[x["id"]]) for f, x in picked.values()]


def verify_one(f, x, reasons, delay, timeout):
    url = x.get("officialUrl")
    rec = {"id": x["id"], "file": f, "reasons": reasons, "name": x.get("name"),
           "listed": {k: x.get(k) for k in ("status", "deadline", "startAt", "window", "amountText")},
           "url": url, "http": None, "finalUrl": None, "title": None,
           "dateSnippets": [], "amountSnippets": [], "pdfLinks": [], "error": None}
    if not url:
        rec["error"] = "no_url"
        return rec
    r = fetch(url, delay=delay, timeout=timeout)
    rec.update(http=r["http"], finalUrl=r["finalUrl"], error=r["error"])
    if r["body"]:
        ex = extract(r["body"], r["ctype"])
        rec.update({k: v for k, v in ex.items() if k != "note"})
        if ex.get("note"):
            rec["error"] = rec["error"] or ex["note"]
    return rec


def run_sample(a):
    items = load_all()
    chosen = choose(items, a.random, a.hard, a.seed)
    print(f"抽出 {len(chosen)} 件（全 {len(items)} 件中）", flush=True)
    out = []
    with cf.ThreadPoolExecutor(a.workers) as ex:
        futs = [ex.submit(verify_one, f, x, r, a.delay, a.timeout) for f, x, r in chosen]
        for i, fu in enumerate(cf.as_completed(futs), 1):
            out.append(fu.result())
            if i % 20 == 0:
                print(f"  {i}/{len(futs)}", flush=True)
    out.sort(key=lambda r: (r["file"], r["id"]))
    doc = {"date": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="seconds"),
           "seed": a.seed, "args": {"random": a.random, "hard": a.hard},
           "counts": {"items": len(out), "fetched": sum(1 for r in out if r["http"] and r["http"] < 400),
                      "errors": sum(1 for r in out if r["error"])},
           "items": out}
    write(OUT / "sample.json", doc)


def run_links(a):
    items = [(f, x) for f, x in load_all() if x.get("officialUrl")]
    urls = {}
    for f, x in items:
        urls.setdefault(x["officialUrl"], []).append((f, x))
    print(f"リンク確認 {len(urls)} URL（{len(items)} 件）", flush=True)

    def check(u):
        r = fetch(u, delay=a.delay, timeout=15, method="HEAD")
        # HEAD を拒むサーバーがあるので GET で取り直す
        if r["error"] and r["error"] not in ("robots_disallow", "dns") and r["http"] in (None, 403, 405, 501):
            r = fetch(u, delay=a.delay, timeout=15, max_bytes=1024)
        return u, r

    res = {}
    with cf.ThreadPoolExecutor(16) as ex:
        for i, (u, r) in enumerate(ex.map(check, urls), 1):
            res[u] = r
            if i % 500 == 0:
                print(f"  {i}/{len(urls)}", flush=True)
    by_reason, broken, ok, skipped = {}, [], 0, 0
    for u, r in res.items():
        if r["error"] == "robots_disallow":
            skipped += len(urls[u])
            by_reason["robots_disallow"] = by_reason.get("robots_disallow", 0) + len(urls[u])
            continue
        bad = r["error"] or (r["http"] or 0) >= 400
        if not bad:
            ok += len(urls[u])
            continue
        reason = r["error"] or f"http_{r['http']}"
        for f, x in urls[u]:
            by_reason[reason] = by_reason.get(reason, 0) + 1
            broken.append({"id": x["id"], "file": f, "name": x.get("name"), "url": u, "reason": reason})
    doc = {"date": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="seconds"),
           "total": len(items), "uniqueUrls": len(urls), "ok": ok, "broken": len(broken),
           "skippedRobots": skipped, "by_reason": dict(sorted(by_reason.items(), key=lambda kv: -kv[1])),
           "broken_items": sorted(broken, key=lambda b: (b["reason"], b["id"]))}
    write(OUT / "links.json", doc)


def write(path, doc):
    path.parent.mkdir(parents=True, exist_ok=True)
    s = json.dumps(doc, ensure_ascii=False, indent=1)
    # 3MB を超えたら断片を削って収める
    while len(s.encode()) > 3_000_000 and doc.get("items"):
        for r in doc["items"]:
            r["dateSnippets"] = r["dateSnippets"][: max(3, len(r["dateSnippets"]) - 3)]
            r["amountSnippets"] = r["amountSnippets"][:2]
        s2 = json.dumps(doc, ensure_ascii=False, indent=1)
        if len(s2) == len(s):
            break
        s = s2
    path.write_text(s + "\n", "utf-8")
    print(f"書き出し {path}（{len(s.encode()) // 1024} KB）")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--random", type=int, default=120)
    ap.add_argument("--hard", type=int, default=60)
    ap.add_argument("--seed", type=int, default=20261220)
    ap.add_argument("--links-all", action="store_true")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--delay", type=float, default=1.0)
    ap.add_argument("--timeout", type=float, default=20)
    ap.add_argument("--data", help="入力 data ディレクトリ（テスト用）")
    ap.add_argument("--out", help="出力ディレクトリ（テスト用）")
    a = ap.parse_args()
    global DATA, OUT
    if a.data:
        DATA = Path(a.data)
    if a.out:
        OUT = Path(a.out)
    run_links(a) if a.links_all else run_sample(a)


if __name__ == "__main__":
    main()
