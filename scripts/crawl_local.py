"""全国の自治体公式サイトを巡回し、補助金・助成金のページを data/crawled.json に集める。

- 巡回先は data/localgov.csv（code4fukui/localgovjp、CC0）にある各自治体の公式サイト。
- 発見の巡回は自治体を7組に分け、1日1組ずつ回る（各サイトへの負荷を週1回に抑える）。
  すでに制度を見つけた自治体は毎日見直す。
- robots.txt に従う。同じサイトへは1秒以上あけて取得し、1サイトあたりの取得数に上限を置く。
- 取るのは題名・URL・金額・締切などの事実だけ。本文は保存しない。

使い方: python3 scripts/crawl_local.py [--limit N] [--only 市名,市名] [--all]
"""
import csv
import hashlib
import html
import json
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))
OUT = "data/crawled.json"
UA = "hojokin-navi-crawler/1.0 (+https://hojokin-mu.vercel.app)"
MAX_HUBS, MAX_PAGES, MAX_ITEMS, DELAY, TIMEOUT = 24, 40, 25, 1.0, 15
MAX_SITEMAP = 3  # 読む sitemap の数（索引からたどる子 sitemap を含む）
SHARDS = 7

MONEY = r"補助金|助成金|給付金|支援金|奨励金|応援金|祝金|祝い金|補助事業|助成事業|補助制度|助成制度|費補助|費助成|利子補給"
MONEY_RX = re.compile(MONEY)
HUB_RX = re.compile(MONEY + r"|補助|助成|支援|くらし|暮らし|住まい|住宅|子育て|移住|定住|結婚|事業者|産業|商工|しごと|環境|福祉")
# 制度そのものではないページ
SKIP_RX = re.compile(r"交付決定|採択結果|実績|様式|要綱|Q&A|Ｑ＆Ａ|よくある質問|一覧|入札|公募型|プロポーザル|審査結果|説明会|アンケート|報告書|予算|議会|例規|指定管理|委託")
ENDED_RX = re.compile(r"(受付|募集|申請).{0,8}(終了|締め切り|締切り|〆切)(しました|いたしました|ました)|予算.{0,10}(達し|上限).{0,12}終了")
BUSINESS_RX = re.compile(r"事業者|中小企業|小規模企業|法人|創業|起業|開業|店舗|商店|農業|漁業|林業|畜産|企業立地|雇用|設備投資|販路|事業承継|工場|観光事業|事業所|団体|開設|施設整備|運営費")
PURPOSES = {
    "individual": {
        "care": r"介護|高齢者|要介護|福祉用具|認知症|バリアフリー",
        "moving": r"移住|定住|転入|引越|引っ越|家賃|Uターン|UIJ|賃貸",
        "housing_new": r"住宅取得|新築|マイホーム|住宅購入|空き家.{0,6}(購入|取得)|ZEH|ゼッチ",
        "reform": r"リフォーム|改修|耐震|断熱|省エネ|太陽光|蓄電池|給湯|エコキュート|浄化槽|ブロック塀|空き家|解体|除却|生ごみ|雨水",
        "marriage_child": r"結婚|新婚|出産|妊娠|不妊|子育て|こども|子ども|保育|児童|ひとり親|チャイルドシート",
        "work_study": r"奨学|資格取得|就学|就職|通学|教育訓練|就業",
        "medical_life": r"医療費|検診|予防接種|補聴器|がん|難病|障害|障がい|生活支援|物価高騰|電気代|ガス代|自転車|ヘルメット|免許返納",
    },
    "business": {
        "startup": r"創業|起業|開業|事業承継|スタートアップ",
        "sales": r"販路|展示会|海外展開|観光|インバウンド|ブランド",
        "employment": r"雇用|採用|人材|賃上げ|研修|働き方|奨学金返還",
        "it": r"IT|ＩＴ|DX|ＤＸ|デジタル|キャッシュレス",
        "energy": r"省エネ|脱炭素|再エネ|太陽光|蓄電|EV|電気自動車",
        "equipment": r"設備|機器|機械|導入|店舗改装|改修|省力化",
        "other_biz": r"農業|漁業|林業|畜産|商店街|物価高騰|利子補給|信用保証",
    },
}
# 補助金の一覧や窓口ページが置かれやすいURLの語（sitemap と一覧ページ探しに使う）
URL_HINT_RX = re.compile(r"hojo|josei|joseikin|hojokin|kyufu|shienkin|subsidy|grant", re.I)
# 補助金をまとめたページ（優先して開く）
STRONG_HUB_RX = re.compile(r"補助|助成|給付|支援制度|支援金|奨励")
REASONS, _rlock = {}, threading.Lock()


def note(reason):
    with _rlock:
        REASONS[reason] = REASONS.get(reason, 0) + 1


ZEN = str.maketrans("０１２３４５６７８９，．", "0123456789,.")

_last, _lock = {}, threading.Lock()
# 取得に失敗した理由（URL → 理由）。トップページに届かない自治体の内訳に使う
LAST_ERR = {}
FAILURES, _flock = [], threading.Lock()


def why(e):
    """例外を短い理由に直す。"""
    if isinstance(e, urllib.error.HTTPError):
        return f"HTTP {e.code}"
    r = getattr(e, "reason", e)
    t = f"{type(r).__name__} {r}"
    if "CERTIFICATE" in t or "SSL" in t:
        return "SSL証明書"
    if "timed out" in t or isinstance(r, TimeoutError):
        return "時間切れ"
    if "Name or service not known" in t or "getaddrinfo" in t or "NXDOMAIN" in t:
        return "DNS"
    if "refused" in t:
        return "接続拒否"
    if "reset" in t or "RemoteDisconnected" in t:
        return "切断"
    return f"{type(r).__name__}: {str(r)[:60]}"


def fetch(url, accept="html"):
    """1つのサイトへは DELAY 秒以上あけて取得する。HTML以外と失敗は None。"""
    host = urllib.parse.urlsplit(url).netloc
    with _lock:
        wait = _last.get(host, 0) + DELAY - time.time()
        _last[host] = max(time.time(), _last.get(host, 0) + DELAY)
    if wait > 0:
        time.sleep(wait)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html" if accept == "html" else "application/xml,text/xml", "Accept-Language": "ja"})
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            ctype = r.headers.get("Content-Type", "")
            if accept not in ctype:
                LAST_ERR[url] = f"HTML以外（{ctype.split(';')[0] or '不明'}）"
                return None
            raw = r.read(1_500_000)
            final = r.geturl()
    except Exception as e:
        LAST_ERR[url] = why(e)
        return None
    m = re.search(r"charset=([\w-]+)", ctype) or re.search(rb"charset=[\"']?([\w-]+)", raw[:3000])
    enc = (m.group(1).decode() if m and isinstance(m.group(1), bytes) else m.group(1) if m else "utf-8").lower()
    for e in (enc, "utf-8", "cp932", "euc_jp"):
        try:
            return final, raw.decode(e)
        except (UnicodeDecodeError, LookupError):
            continue
    return final, raw.decode("utf-8", "replace")


def text_of(fragment):
    t = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", fragment)
    t = html.unescape(re.sub(r"<[^>]+>", " ", t))
    return re.sub(r"\s+", " ", t).strip()


def links(base, page, host):
    """同じサイト内のリンクを (URL, リンク文字) で返す。"""
    out = []
    for m in re.finditer(r'(?is)<a\s[^>]*href=["\']([^"\'#]+)["\'][^>]*>(.*?)</a>', page):
        url = urllib.parse.urljoin(base, html.unescape(m.group(1).strip()))
        u = urllib.parse.urlsplit(url)
        if u.scheme not in ("http", "https") or u.netloc != host:
            continue
        if re.search(r"\.(pdf|docx?|xlsx?|zip|jpe?g|png|gif|csv|pptx?)$", u.path, re.I):
            continue
        out.append((urllib.parse.urlunsplit((u.scheme, u.netloc, u.path, u.query, "")), text_of(m.group(2))[:80]))
    return out


def yen(num, unit):
    n = float(num.replace(",", ""))
    n *= {"億": 1e8, "万": 1e4, "千": 1e3}.get(unit, 1)
    if n < 1000 or n > 5e10:
        return None
    if n >= 1e8:
        return f"{n / 1e8:g}億円"
    if n >= 1e4:
        return f"{n / 1e4:g}万円"
    return f"{int(n):,}円"


def amount_of(text):
    t = text.translate(ZEN)
    m = re.search(r"(上限|最大|最高|限度額|限度)[^0-9。]{0,14}([0-9][0-9,.]*)\s*(億|万|千)?円", t) or re.search(r"([0-9][0-9,.]*)\s*(億|万|千)?円\s*(?:を|が)?(上限|限度|まで)", t)
    amount = None
    if m:
        g = m.groups()
        num, unit = (g[1], g[2]) if g[0] in ("上限", "最大", "最高", "限度額", "限度") else (g[0], g[1])
        try:
            v = yen(num, unit or "")
            amount = f"上限{v}" if v else None
        except ValueError:
            amount = None
    r = re.search(r"(補助率|助成率)[^0-9。]{0,10}((?:[0-9]+\s*分の\s*[0-9]+)|(?:[0-9]+/[0-9]+)|(?:[0-9]+\s*[%％])|(?:[0-9]+割))", t) or re.search(r"(費用|経費|工事費|購入費)の\s*((?:[0-9]+\s*分の\s*[0-9]+)|(?:[0-9]+/[0-9]+)|(?:[0-9]+\s*[%％]))", t)
    rate = re.sub(r"\s", "", r.group(2)) if r else None
    if not amount:
        g = re.search(r"([0-9][0-9,.]*)\s*(億|万|千)?円\s*(?:を|の)?\s*(補助|助成|支給|交付|給付|贈呈|支援)", t) or re.search(r"(?:1人|１人|一人|1世帯|1件)(?:あたり|当たり|につき)\s*([0-9][0-9,.]*)\s*(億|万|千)?円()", t)
        if g:
            try:
                v = yen(g.group(1), g.group(2) or "")
            except ValueError:
                v = None
            if v:
                amount = f"{v}を{g.group(3)}" if g.group(3) else f"1人あたり{v}"
    if amount and rate:
        return f"{amount}、補助率 {rate}"
    return amount or (f"補助率 {rate}" if rate else None)


def deadline_of(text, today):
    """「令和9年2月26日まで」のような締切を読む。今日から2年以内の未来だけ採る。"""
    t = text.translate(ZEN)
    best = None
    for m in re.finditer(r"(?:令和\s*([0-9]+|元)|(20[0-9]{2}))\s*年\s*([0-9]{1,2})\s*月\s*([0-9]{1,2})\s*日[^。]{0,12}?(まで|締切|〆切|必着|消印)", t):
        y = int(m.group(2)) if m.group(2) else 2018 + (1 if m.group(1) == "元" else int(m.group(1)))
        try:
            d = datetime(y, int(m.group(3)), int(m.group(4))).date()
        except ValueError:
            continue
        if today <= d <= today + timedelta(days=730) and (best is None or d > best):
            best = d
    return best.isoformat() if best else None


def classify(title, body):
    audience = "business" if BUSINESS_RX.search(title) else "individual"
    scored = []
    for pid, rx in PURPOSES[audience].items():
        n = len(re.findall(rx, title)) * 5 + min(len(re.findall(rx, body[:3000])), 4)
        if n >= 5:
            scored.append((n, pid))
    scored.sort(reverse=True)
    return audience, [p for _, p in scored[:2]]


CRUMB_RX = re.compile(r"ページID[：:]\s*\d+|(最終)?更新日[：:]?\s*[0-9０-９]{4}年\s*[0-9０-９]+月\s*[0-9０-９]+日(更新)?|公開日[：:]?\s*[0-9０-９]{4}年\s*[0-9０-９]+月\s*[0-9０-９]+日|印刷ページ表示|ページ番号\s*[0-9]+|大きな文字で印刷|印刷|本文へ|サイト内検索|サイトマップ|現在の位置|Adobe|JavaScript|Tweet|ツイート|シェア|LINEで送る")
GENERIC_RX = re.compile(r"公式(ホームページ|サイト|ウェブサイト)|ホームページです|ウェブサイトです|発信しています|のページです|情報ページ|情報をお届け|豊かな")


def summary_of(page, body, title, lg):
    """制度の説明文を1文だけ採る。サイト共通の紹介文やパンくずは捨てる。"""
    desc = re.search(r'(?is)<meta\s+name=["\']description["\']\s+content=["\']([^"\']{20,})', page)
    if desc:
        d = html.unescape(desc.group(1)).strip()
        if not GENERIC_RX.search(d) and not CRUMB_RX.search(d) and d != title:
            return d[:120]
    after = body.split(title, 1)[-1] if title in body else body
    after = CRUMB_RX.sub(" ", after)
    for sent in re.split(r"(?<=。)", after[:4000]):
        sent = re.sub(r"\s+", " ", sent).strip()
        sent = re.split(r"[＞>]\s*", sent)[-1].strip()  # パンくずの残りを落とす
        if title in sent:  # 見出しが文の中にあれば、その後ろから
            sent = sent.split(title)[-1].strip()
        words = sent.split(" ")
        if len(words) > 4:  # メニューの単語が並ぶ部分を落とし、最後の長い塊を採る
            sent = words[-1] if len(words[-1]) >= 20 else ""
        sent = re.sub(r"^((について|のご案内|とは|概要|内容|事業の概要|制度の概要|目的)\s*)+", "", sent)
        if 20 <= len(sent) <= 160 and sent.endswith("。") and re.search(r"補助|助成|支給|交付|支援|給付|対象", sent) and not re.match(r"[※・●○■◆（(「0-9０-９]", sent):
            return sent[:120]
    return ""


SUFFIX_RX = re.compile(r"\s*(のお知らせ|のご案内|について|をご利用ください|を実施しています|を受け付けています)\s*$")
ENDED_TITLE_RX = re.compile(r"(受付|募集|申請)(は)?終了|【終了】|（終了）|締め切りました")


def reiwa_fy(today):
    return (today.year - 2018) if today.month >= 4 else (today.year - 2019)


def normalize(items, today):
    """保存前の後処理。題名の整形、終了の判定、古い年度の除外、重複の統合。"""
    cur, out, seen = reiwa_fy(today), [], set()
    zen = str.maketrans("０１２３４５６７８９", "0123456789")
    for it in items:
        name = it["name"]
        city = it["cities"][0]
        parts = [x for x in re.split(r"\s*[｜|／]\s*", name) if x]
        money = [x for x in parts if MONEY_RX.search(x)]
        name = money[0] if money else parts[0]
        if city not in name and not name.startswith("【"):
            name = f"【{city}】{name}"
        name = SUFFIX_RX.sub("", name).strip()
        it["name"] = name
        fy = re.search(r"令和\s*([0-9０-９]+|元)\s*年度", name)
        if fy:
            n = 1 if fy.group(1) == "元" else int(fy.group(1).translate(zen))
            if n < cur - 1:
                continue
            if n == cur - 1:
                it["status"] = "ended"
        if re.search(r"平成[0-9０-９]+年度", name):
            continue
        if ENDED_TITLE_RX.search(name):
            it["status"] = "ended"
        if it.get("status") == "ended":
            it["deadline"] = None
        key = (city, re.sub(r"【[^】]*】|令和\S*年度|\s", "", name))
        if key in seen:
            continue
        seen.add(key)
        out.append(it)
    return out


def sitemap_urls(root, sitemaps, allowed):
    """sitemap.xml から補助金らしいURLを拾う。リンク文字が無いので URL の語で選ぶ。"""
    out, todo, read = [], list(sitemaps) or [urllib.parse.urljoin(root, "/sitemap.xml")], 0
    while todo and read < MAX_SITEMAP:
        sm = todo.pop(0)
        read += 1
        if not allowed(sm):
            continue
        got = fetch(sm, accept="xml")
        if not got:
            continue
        locs = re.findall(r"(?is)<loc>\s*([^<\s]+)\s*</loc>", got[1])
        if re.search(r"(?is)<sitemapindex", got[1]):
            todo += [u for u in locs if URL_HINT_RX.search(u)] + [u for u in locs if not URL_HINT_RX.search(u)][:1]
            continue
        out += [html.unescape(u) for u in locs if URL_HINT_RX.search(urllib.parse.urlsplit(u).path)]
    return out[:200]


def alt_roots(root):
    """登録URLのほか、https/http と www の有無を入れ替えたURLも試す。"""
    u = urllib.parse.urlsplit(root)
    host = u.netloc
    other = host[4:] if host.startswith("www.") else "www." + host
    out = []
    for scheme in (u.scheme, "https" if u.scheme == "http" else "http"):
        for h in (host, other):
            v = urllib.parse.urlunsplit((scheme, h, u.path or "/", u.query, ""))
            if v not in out:
                out.append(v)
    return out[:3]


def crawl_site(lg, today):
    """1自治体を巡回して制度の一覧を返す。サイトに届かなければ None（前回の結果を残す合図）。"""
    root = lg["url"]
    rp = urllib.robotparser.RobotFileParser()
    sitemaps = []
    try:
        req = urllib.request.Request(urllib.parse.urljoin(root, "/robots.txt"), headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            lines = r.read(200_000).decode("utf-8", "replace").splitlines()
        rp.parse(lines)
        sitemaps = [l.split(":", 1)[1].strip() for l in lines if l.lower().startswith("sitemap:")]
    except Exception:
        rp.parse([])
    allowed = lambda u: rp.can_fetch(UA, u)
    if not allowed(root):
        note("robots.txt で拒否")
        return None
    top, tried = None, []
    for url in alt_roots(root):
        for attempt in range(2):  # 一時的な失敗に備えて、少し待ってもう一度
            top = fetch(url)
            if top or LAST_ERR.get(url) in ("DNS", "HTTP 404", "HTTP 410"):
                break
            time.sleep(8)
        tried.append(f"{url} → {LAST_ERR.get(url, '?')}")
        if top:
            break
    if not top:
        note("トップページに届かない")
        with _flock:
            FAILURES.append({"pref": lg.get("pref", ""), "city": lg["city"], "url": root, "tried": tried})
        return None
    host = urllib.parse.urlsplit(top[0]).netloc  # www なしからの転送に合わせる
    seen, hubs, cands = {top[0]}, [], {}

    def scan(base, page):
        for url, label in links(base, page, host):
            if url in seen or not allowed(url):
                continue
            if MONEY_RX.search(label) and not SKIP_RX.search(label):
                cands.setdefault(url, label)
            elif HUB_RX.search(label) and len(hubs) < 120:
                # 補助・助成の一覧らしいものは前へ
                if STRONG_HUB_RX.search(label) or URL_HINT_RX.search(url):
                    hubs.insert(sum(1 for h in hubs if h[1]), (url, True))
                else:
                    hubs.append((url, False))
            seen.add(url)

    scan(*top)
    opened = 0
    while hubs and opened < MAX_HUBS:
        url, _ = hubs.pop(0)
        opened += 1
        got = fetch(url)
        if got:
            scan(*got)
    # リンクから見つからないときは sitemap.xml を見る
    if len(cands) < 5:
        for url in sitemap_urls(root, sitemaps, allowed):
            u = urllib.parse.urlsplit(url)
            if u.netloc == host and url not in seen and allowed(url):
                seen.add(url)
                cands.setdefault(url, "")
    if not cands:
        note("制度ページの候補が見つからない")
        return []

    items = []
    for url, label in list(cands.items())[:MAX_PAGES]:
        got = fetch(url)
        if not got:
            continue
        final, page = got
        h1 = re.search(r"(?is)<h1[^>]*>(.*?)</h1>", page)
        ttl = re.search(r"(?is)<title[^>]*>(.*?)</title>", page)
        title = text_of(h1.group(1)) if h1 else ""
        if not MONEY_RX.search(title):
            title = re.split(r"[|｜／/\-–—:：]\s", text_of(ttl.group(1)) if ttl else "")[0].strip()
        title = re.sub(r"\s+", " ", title)[:70]
        if not MONEY_RX.search(title) or SKIP_RX.search(title) or len(title) < 6:
            continue
        main = re.search(r'(?is)<(main|article)[^>]*>(.*?)</\1>', page)
        body = text_of(main.group(2) if main else page)
        if len(body) < 200 or not re.search(r"対象|申請|交付", body):
            continue
        audience, purposes = classify(title, body)
        if not purposes:
            continue
        ended = bool(ENDED_RX.search(body[:1500]))
        summary = summary_of(page, body, title, lg)
        item = {
            "id": "lc-" + hashlib.sha1(final.encode()).hexdigest()[:12],
            "name": title if lg["city"].split(" ")[0] in title else f"【{lg['city'].replace(' ', '')}】{title}",
            "audience": audience,
            "level": "municipality",
            "purposes": purposes,
            "summary": summary[:120],
            "amountText": amount_of(body),
            "caution": "自治体の公式ページから自動で収集した情報です。金額・締切・対象は公式ページで確認してください。",
            "agency": lg["city"].replace(" ", ""),
            "officialUrl": final,
            "window": f"{lg['city'].replace(' ', '')}の担当課（公式ページに記載）",
            "verifiedAt": None,
            "source": "crawl",
            "prefs": [lg["pref"]],
            "cities": [lg["city"].replace(" ", "")],
            "deadline": None if ended else deadline_of(body, today),
            "fetchedAt": today.isoformat(),
        }
        if ended:
            item["status"] = "ended"
        if not any(i["name"] == item["name"] or i["officialUrl"] == final for i in items):
            items.append(item)
        if len(items) >= MAX_ITEMS:
            break
    note("制度あり" if items else "候補はあったが制度として採れない")
    return items


def main():
    today = datetime.now(JST).date()
    args = sys.argv[1:]
    opt = lambda k: args[args.index(k) + 1] if k in args else None
    rows = [r for r in csv.DictReader(open("data/localgov.csv", encoding="utf-8-sig")) if r["url"].startswith("http")]
    # 政令市の区は市のサイトの一部なので、市だけを回る
    rows = [r for r in rows if not re.search(r"市 .+区$", r["city"])]
    try:
        old = json.load(open(OUT, encoding="utf-8"))
    except FileNotFoundError:
        old = []
    known = {p["cities"][0] for p in old}
    shard = today.toordinal() % SHARDS
    if opt("--only"):
        names = set(opt("--only").split(","))
        todo = [r for r in rows if r["city"].replace(" ", "") in names]
    elif "--all" in args:
        todo = rows
    else:
        todo = [r for r in rows if int(r["lgcode"] or 0) % SHARDS == shard or r["city"].replace(" ", "") in known]
    if opt("--limit"):
        todo = todo[: int(opt("--limit"))]
    print(f"{today} 組{shard}: {len(todo)}自治体を巡回する（全{len(rows)}）", file=sys.stderr)

    results = {}
    def work(lg):
        try:
            return lg, crawl_site(lg, today)
        except Exception as e:  # 1サイトの失敗で全体を止めない
            print(f"error {lg['city']}: {e}", file=sys.stderr)
            note("例外")
            return lg, None
    with ThreadPoolExecutor(32) as ex:
        for lg, items in ex.map(work, todo):
            results[lg["city"].replace(" ", "")] = items
    reached = {c for c, v in results.items() if v is not None}
    found = sum(len(v) for v in results.values() if v)
    # 届いた自治体は今回の結果で置き換える。届かなかった自治体は前回の結果を残す。
    out = [p for p in old if p["cities"][0] not in reached] + [p for v in results.values() if v for p in v]
    out = normalize(out, today)
    out.sort(key=lambda p: (p["prefs"][0], p["cities"][0], p["name"]))
    print(f"届いた {len(reached)}/{len(todo)}自治体、制度 {found}件。合計 {len(out)}件（前回 {len(old)}件）", file=sys.stderr)
    for k, v in sorted(REASONS.items(), key=lambda kv: -kv[1]):
        print(f"  {k}: {v}", file=sys.stderr)
    if todo and len(reached) < len(todo) * 0.3 and "--force" not in args:
        sys.exit("届いた自治体が3割未満。通信の不調を疑い、上書きしない（--force で強制）")
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    # 届かなかった自治体と理由を残す（次の修正の材料）
    FAILURES.sort(key=lambda f: (f["pref"], f["city"]))
    kinds = {}
    for f in FAILURES:
        k = f["tried"][0].split(" → ")[-1].split(":")[0] if f["tried"] else "?"
        kinds[k] = kinds.get(k, 0) + 1
    for k, v in sorted(kinds.items(), key=lambda kv: -kv[1]):
        print(f"  届かない理由 {k}: {v}", file=sys.stderr)
    json.dump({"date": str(today), "reasons": kinds, "sites": FAILURES}, open("data/crawl_failures.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
