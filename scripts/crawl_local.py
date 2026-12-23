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
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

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
CONN, ZERO = {}, {}  # (都道府県, 市町村) → 接続の結果 / 制度0件の理由


_openers = {}


def opener_for(url):
    """サイトごとにクッキーを保つ。クッキーを渡さないと 302 を繰り返すサイトがある。"""
    import http.cookiejar
    host = urllib.parse.urlsplit(url).netloc
    with _lock:
        if host not in _openers:
            _openers[host] = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        return _openers[host]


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


RETRY_WAIT = int(os.environ.get("CRAWL_RETRY_WAIT", "180"))


def fetch(url, accept="html"):
    """1つのサイトへは DELAY 秒以上あけて取得する。HTML以外と失敗は None。"""
    host = urllib.parse.urlsplit(url).netloc
    with _lock:
        wait = _last.get(host, 0) + DELAY - time.time()
        _last[host] = max(time.time(), _last.get(host, 0) + DELAY)
    if wait > 0:
        time.sleep(wait)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": {"html": "text/html", "pdf": "application/pdf"}.get(accept, "application/xml,text/xml"), "Accept-Language": "ja"})
        with opener_for(url).open(req, timeout=TIMEOUT) as r:
            ctype = r.headers.get("Content-Type", "")
            if accept not in ctype:
                LAST_ERR[url] = f"HTML以外（{ctype.split(';')[0] or '不明'}）"
                return None
            raw = r.read(1_500_000 if accept != "pdf" else 4_000_000)
            final = r.geturl()
        if accept == "pdf":
            return final, raw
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


# ---- 受付状況の判定（根拠のない「公募中」は出さない） ----------------------------
# judge(text, today) は純粋関数。ページ本文（表は「見出し：値。」の形に直したもの）から
# status / deadline / startAt / basis / basisKind / fiscalYear / conditionalDeadlines /
# completionDeadline を返す。根拠が読めなければ必ず status "unknown"。
KANJI_NUM = {"〇": 0, "零": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}
ERA = {"令和": 2018, "平成": 1988}
APP_KW = re.compile(r"申請期間|受付期間|募集期間|申込期間|申し込み期間|申請期限|受付期限|募集期限|申込期限|申込み期限|提出期限|締切|締め切り|〆切|受付|申請|募集|申込")
APP_AFTER = re.compile(r"^[^。]{0,14}?(まで|必着|締切|締め切り|〆切|消印|期限|をもって|で受付)")
COMPLETION_KW = re.compile(r"完了|実績報告|竣工|しゅん工|工事期限|事業期間|支払")
COND_KW = re.compile(r"ただし|但し|※|の場合|世帯は|方は|については|に限り")
_N = r"[0-9０-９一二三四五六七八九十]+\s*(?:か月|ヶ月|ケ月|カ月|箇月|ヵ月|年|日)以内"
ROLLING_RX = re.compile(r"[^。、\s]{1,24}?(?:日|月)(?:の翌日|の翌月|の属する月の翌月)?(?:から|より|以後)(?:起算して)?、?" + _N + r"(?:に|で)?、?(?:申請|提出|請求|申し込|申込)"
                        r"|(?:申請|提出|請求)(?:期限|期間)[^。]{0,30}?(?:日|月)(?:の翌日|の翌月)?(?:から|より|以後)(?:起算して)?、?" + _N)
FIXED_DATE_RX = re.compile(r"(?:令和|平成)?\s*[0-9０-９元]+\s*年\s*[0-9０-９]+\s*月\s*[0-9０-９]+\s*日")
COND_END = re.compile(r"次第|しましたら|したら|場合|可能性|ときは|時点で|際は|予定数|見込み")
ENDED_KW = re.compile(r"受付(は|を)?終了|受付を締め切|募集(は|を)?終了|申請(の)?受付(は|を)?終了|予算(額|の上限)?に達し|予算の上限|予算上限|募集を停止|受付を停止|受付を休止|をもって終了|終了しました|終了いたしました|締め切りました|締切りました")
REOPEN_KW = re.compile(r"再開|延長|追加募集|二次募集|2次募集|第2次募集|第二次募集|再募集|三次募集|3次募集")
NOISE_RX = re.compile(r"(最終)?(更新日|公開日|掲載日|作成日|登録日)[：:\s]*\S{0,4}?[0-9]{1,4}年[0-9]{1,2}月[0-9]{1,2}日")
FY_RX = re.compile(r"(令和|平成)\s*([0-9]{1,2}|元)\s*年度|(20[0-9]{2})\s*年度")
DATE_RX = re.compile(
    r"(?:(?P<era>令和|平成)\s*(?P<ey>[0-9]{1,2}|元)\s*年\s*|(?P<wy>20[0-9]{2})\s*年\s*|(?P<rel>翌年|同年|翌年度)\s*)?"
    r"(?P<m>[0-9]{1,2})\s*月\s*(?:(?P<d>[0-9]{1,2})\s*日|(?P<end>末))"
    r"|(?P<sy>20[0-9]{2})\s*[/.\-]\s*(?P<sm>[0-9]{1,2})\s*[/.\-]\s*(?P<sd>[0-9]{1,2})(?![0-9])"
    r"|(?P<rr>[RＲ])\s*(?P<ry>[0-9]{1,2})\s*[.．/]\s*(?P<rm>[0-9]{1,2})\s*[.．/]\s*(?P<rd>[0-9]{1,2})(?![0-9])"
)
# 締切に見えて締切ではない日付の文脈（年齢・有効期限・閉庁・制度の変更・更新日など）
NOT_DEADLINE = re.compile(r"歳|満[0-9０-９]|達する|生まれ|出生|有効期限|有効期間|利用可能|使用でき|閉庁|休庁|年末年始|休業|更新|改正|変更|施行|適用|以降|保険証|受給者証|資格|治療|受診|診療|対象期間|事業期間|毎年|頃|ごろ")
STRONG_APP = re.compile(r"申請|受付|募集|申込|申し込|提出|締切|締め切|〆切|期限")
RANGE_SEP = re.compile(r"^[^。0-9]{0,14}?(～|〜|~|－|から|より|―|ー|‐)\s*")


def _kanji(m):
    s = m.group(1)
    if "十" in s:
        a, _, b = s.partition("十")
        n = (KANJI_NUM.get(a, 1) if a else 1) * 10 + (KANJI_NUM.get(b, 0) if b else 0)
    else:
        n = int("".join(str(KANJI_NUM[c]) for c in s))
    return f"{n}{m.group(2)}"


def norm_text(text):
    t = text.translate(str.maketrans("０１２３４５６７８９，．／－：", "0123456789,./-:"))
    t = re.sub(r"([〇零一二三四五六七八九十]{1,3})(年度|年|月|日)", _kanji, t)
    t = re.sub(r"(令和|平成)\s*元\s*年", lambda m: m.group(1) + "1年", t)
    return NOISE_RX.sub(" ", t)


def fy_of(d):
    return d.year if d.month >= 4 else d.year - 1


def page_fiscal_year(t):
    found = []
    for m in FY_RX.finditer(t):
        y = ERA[m.group(1)] + int(m.group(2)) if m.group(1) else int(m.group(3))
        found.append(y)
    if not found:
        return None
    return max(set(found), key=lambda y: (found.count(y), y))


def _dates(t, fy, today):
    """本文中の日付を (位置, 終わり, date) で返す。年のない日付は前の日付か年度から補う。"""
    out, last = [], None
    for m in DATE_RX.finditer(t):
        try:
            if m.group("sy"):
                d = date(int(m.group("sy")), int(m.group("sm")), int(m.group("sd")))
            elif m.group("rr"):
                d = date(2018 + int(m.group("ry")), int(m.group("rm")), int(m.group("rd")))
            else:
                mo = int(m.group("m"))
                if m.group("era"):
                    y = ERA[m.group("era")] + int(m.group("ey"))
                elif m.group("wy"):
                    y = int(m.group("wy"))
                elif m.group("rel") == "翌年" and last:
                    y = last.year + 1
                elif m.group("rel") == "翌年度" and last:
                    y = fy_of(last) + 1 + (1 if mo <= 3 else 0)
                elif last:
                    y = last.year + (1 if mo < last.month else 0)
                else:
                    base = fy if fy else fy_of(today)
                    y = base + (1 if mo <= 3 else 0)
                if m.group("end"):
                    nxt = date(y + (mo == 12), mo % 12 + 1, 1)
                    d = nxt - timedelta(days=1)
                else:
                    d = date(y, mo, int(m.group("d")))
        except (ValueError, KeyError):
            continue
        if d.year < 2000 or d > today + timedelta(days=365 * 3):
            continue
        out.append((m.start(), m.end(), d))
        last = d
    return out


def _snip(t, a, b):
    a = max(0, a - 60)
    s = t[a:b + 40].strip()
    return s[:160]


def judge(text, today):
    t = norm_text(text or "")
    fy = page_fiscal_year(t)
    res = {"status": "unknown", "deadline": None, "startAt": None, "basis": None, "basisKind": "none",
           "fiscalYear": fy, "conditionalDeadlines": [], "completionDeadline": None}
    dates = _dates(t, fy, today)
    primary, cond, completion, starts = [], [], [], []  # (date, pos, end)
    i = 0
    while i < len(dates):
        a, b, d = dates[i]
        before = t[max(0, a - 30):a]
        # 直前の句点より後ろだけを文脈とする
        before = re.split(r"[。\n]", before)[-1]
        after = t[b:b + 20]
        rng = RANGE_SEP.match(t[b:b + 20]) if i + 1 < len(dates) else None
        if rng and dates[i + 1][0] <= b + rng.end() + 1:
            a2, b2, d2 = dates[i + 1]
            ctx = before
            if COMPLETION_KW.search(ctx[-14:]):
                completion.append((d2, a, b2))
            elif (APP_KW.search(ctx) or APP_KW.search(t[b2:b2 + 10])) and not NOT_DEADLINE.search(ctx[-20:] + t[b2:b2 + 8]):
                starts.append((d, a, b2))
                (cond if COND_KW.search(ctx) else primary).append((d2, a, b2))
            i += 2
            continue
        near = before[-16:]
        if COMPLETION_KW.search(near) or COMPLETION_KW.search(after[:10]):
            completion.append((d, a, b))
        elif re.search(r"例[:：]|例えば|〈例〉|（例）", before[-30:]):
            pass  # 記入例・計算例の日付は締切ではない
        elif (STRONG_APP.search(before[-24:]) or (APP_AFTER.match(after) and STRONG_APP.search(after[:16]))) and not NOT_DEADLINE.search(before[-20:] + after[:10]):
            if APP_AFTER.match(after) or re.search(r"期限|締切|締め切り|〆切|期間", before):
                (cond if COND_KW.search(before) and primary else primary).append((d, a, b))
        i += 1
    if completion:
        res["completionDeadline"] = max(completion)[0].isoformat()
    for d, a, b in cond:
        seg = re.split(r"[。]", t[max(0, a - 50):a])[-1]
        m = COND_KW.search(seg)
        c = seg[m.start():] if m else seg
        c = re.sub(r"^(ただし|但し|※)[、,\s]*", "", c).strip(" 、,：:")
        res["conditionalDeadlines"].append({"condition": c[:60], "deadline": d.isoformat()})

    # 「予算がなくなり次第受付を終了します」「終了する場合があります」は条件付きの予告で、終了の告知ではない
    ended = [m for m in ENDED_KW.finditer(t) if not COND_END.search(t[max(0, m.start() - 14):m.end() + 14])]
    reopen = [m for m in REOPEN_KW.finditer(t)]
    if ended:
        # 終了の告知より後ろに再開・追加募集があり、その後に未来の締切があれば受付中
        for r in reopen:
            fut = [p for p in primary + cond if p[1] >= r.start() - 40 and p[0] >= today]
            if fut:
                d, a, b = min(fut, key=lambda p: p[1])
                res.update(status="open", deadline=d.isoformat(), basisKind="reopened", basis=_snip(t, min(a, r.start()), b))
                st = [s for s in starts if s[2] == b]
                if st:
                    res["startAt"] = st[0][0].isoformat()
                    if st[0][0] > today:
                        res["status"] = "upcoming"
                return res
        e = ended[0]
        past = [p for p in primary if p[0] <= today]
        res.update(status="ended", basisKind="ended_notice", basis=_snip(t, e.start(), e.end()))
        if past:
            res["deadline"] = max(past)[0].isoformat()
        return res

    if primary:
        d, a, b = max(primary)
        st = [s for s in starts if s[2] == b]
        res["deadline"] = d.isoformat()
        res["basis"] = _snip(t, a, b)
        res["basisKind"] = "period" if st else "deadline"
        if st:
            res["startAt"] = st[0][0].isoformat()
        alive = max([d] + [date.fromisoformat(c["deadline"]) for c in res["conditionalDeadlines"]])
        if alive < today:
            res["status"] = "ended"
        elif st and st[0][0] > today:
            res["status"] = "upcoming"
        else:
            res["status"] = "open"
        return res

    # 人ごとに期限が決まる申請（「購入日の翌日から1年以内に申請」）。今年度か年度の記載がないページだけ受付中とする
    cur_fy = today.year if today.month >= 4 else today.year - 1
    for m in ROLLING_RX.finditer(t):
        s0 = t.rfind("。", 0, m.start()) + 1
        s1 = t.find("。", m.end())
        sentence = t[s0:s1 if s1 >= 0 else len(t)]
        if FIXED_DATE_RX.search(sentence) or (fy is not None and fy < cur_fy):
            continue
        res.update(status="open", basisKind="rolling", basis=_snip(t, m.start(), m.end()),
                   rollingDeadline=re.sub(r"^(申請期限|申請期間|提出期限)[は、：:\s]*", "", m.group(0)).strip())
        return res

    if fy is not None:
        m = FY_RX.search(t)
        res["basisKind"] = "fiscal_year_only"
        res["basis"] = _snip(t, m.start(), m.end()) if m else None
    return res


TABLE_HEAD_RX = re.compile(r"申請期間|受付期間|募集期間|申込期間|申請期限|締切|締め切り|受付期限|募集期限|申込期限|受付|完了期限|実績報告")


def flatten_tables(page):
    """表（<tr>の見出しと値、<dl>のdt/dd）から期間・期限の行だけを「見出し：値。」の文にして返す。"""
    out = []
    for row in re.findall(r"(?is)<tr[^>]*>(.*?)</tr>", page):
        cells = [text_of(c) for c in re.findall(r"(?is)<t[hd][^>]*>(.*?)</t[hd]>", row)]
        if len(cells) >= 2 and TABLE_HEAD_RX.search(cells[0]):
            out.append(f"{cells[0]}：{' '.join(cells[1:])}。")
    for dt, dd in re.findall(r"(?is)<dt[^>]*>(.*?)</dt>\s*<dd[^>]*>(.*?)</dd>", page):
        h = text_of(dt)
        if TABLE_HEAD_RX.search(h):
            out.append(f"{h}：{text_of(dd)}。")
    return " ".join(out)


PDF_LINK_RX = re.compile(r"募集|要綱|要領|案内|チラシ")


def pdf_judge(base, page, host, allowed, today):
    """HTMLで決められないとき、募集案内などのPDFを1つだけ読む。pypdf が無ければ何もしない。"""
    try:
        from pypdf import PdfReader
    except ImportError:
        return None
    for m in re.finditer(r'(?is)<a\s[^>]*href=["\']([^"\'#]+\.pdf)["\'][^>]*>(.*?)</a>', page):
        if not PDF_LINK_RX.search(text_of(m.group(2))):
            continue
        url = urllib.parse.urljoin(base, html.unescape(m.group(1).strip()))
        if urllib.parse.urlsplit(url).netloc != host or not allowed(url):
            return None
        got = fetch(url, accept="pdf")
        if not got:
            return None
        try:
            import io
            reader = PdfReader(io.BytesIO(got[1]))
            text = " ".join((p.extract_text() or "") for p in reader.pages[:4])
        except Exception:
            return None
        v = judge(re.sub(r"\s+", " ", text), today)
        if v["status"] == "unknown":
            return None
        v["basis"] = ("[PDF] " + (v["basis"] or ""))[:160]
        v["basisUrl"] = url
        return v
    return None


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
        # 根拠の項目が無い古い保存データ：根拠なしとして扱う（終了だけは残す）
        if "basisKind" not in it:
            ended = it.get("status") == "ended"
            it.update(status="ended" if ended else "unknown", basis=None, basisKind="none",
                      startAt=None, fiscalYear=None, conditionalDeadlines=[], completionDeadline=None)
            if ended:
                it["deadline"] = None
        if it.get("status") not in ("open", "upcoming", "ended", "unknown"):
            it["status"] = "unknown"
        fy = re.search(r"令和\s*([0-9０-９]+|元)\s*年度", name)
        if fy:
            n = 1 if fy.group(1) == "元" else int(fy.group(1).translate(zen))
            if n < cur - 1:
                continue
            if n == cur - 1 and it["status"] != "ended":
                # 前年度の題名で、今年度の受付の根拠が無いもの → 受付状況不明
                if not (it["status"] in ("open", "upcoming") and it.get("deadline") and it["deadline"] >= today.isoformat()):
                    it.update(status="unknown", basisKind="fiscal_year_only", fiscalYear=2018 + n, basis=name[:160])
        if re.search(r"平成[0-9０-９]+年度", name):
            continue
        if ENDED_TITLE_RX.search(name):
            it.update(status="ended", basisKind="ended_notice", basis=name[:160])
        # 保存済みの締切が過ぎたものは終了へ（再判定）
        if it["status"] in ("open", "upcoming") and it.get("deadline") and it["deadline"] < today.isoformat():
            alive = [c for c in it.get("conditionalDeadlines") or [] if c["deadline"] >= today.isoformat()]
            if not alive:
                it["status"] = "ended"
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
    out = out[:3]
    # 登録URLのパスが古い（トップページの移転）ときは、同じホストのルートを試す
    if (u.path or "/") != "/":
        out.append(urllib.parse.urlunsplit((u.scheme, host, "/", "", "")))
    return out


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
    top, tried, how = None, [], None
    for n, url in enumerate(alt_roots(root)):
        for attempt in range(2):  # 一時的な失敗に備えて、少し待ってもう一度
            top = fetch(url)
            if top:
                how = "first_try_ok" if n == 0 and attempt == 0 else "recovered_by_retry" if n == 0 else "recovered_by_alt_url"
                break
            if LAST_ERR.get(url) in ("DNS", "HTTP 404", "HTTP 410"):
                break
            time.sleep(8)
        tried.append(f"{url} → {LAST_ERR.get(url, '?')}")
        if top:
            break
    key = (lg.get("pref", ""), lg["city"].replace(" ", ""))
    if not top:
        note("トップページに届かない")
        with _flock:
            CONN[key] = "final_fail"
            FAILURES.append({"pref": lg.get("pref", ""), "city": lg["city"], "url": root, "tried": tried})
        return None
    with _flock:
        CONN[key] = how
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
        with _flock:
            ZERO[key] = "制度ページの候補が見つからない"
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
        verdict = judge(flatten_tables(page) + " " + body, today)
        if verdict["status"] == "unknown":
            verdict = pdf_judge(final, page, host, allowed, today) or verdict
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
            "fetchedAt": today.isoformat(),
        }
        item.update(verdict)
        if not any(i["name"] == item["name"] or i["officialUrl"] == final for i in items):
            items.append(item)
        if len(items) >= MAX_ITEMS:
            break
    note("制度あり" if items else "候補はあったが制度として採れない")
    if not items:
        with _flock:
            ZERO[key] = "候補はあったが制度として採れない"
    return items


def excluded_rows(all_rows):
    """巡回しない行の内訳。URLが無い行・政令市の区・その他。"""
    nourl = [r for r in all_rows if not r["url"].startswith("http")]
    rest = [r for r in all_rows if r["url"].startswith("http")]
    wards = [r for r in rest if re.search(r"市 .+区$", r["city"])]
    by_city = {}
    for r in wards:
        c = f"{r['pref']}{r['city'].split(' ')[0]}"
        by_city[c] = by_city.get(c, 0) + 1
    return {
        "total": len(nourl) + len(wards),
        "no_http_url": [f"{r['pref']} {r['city']}（{r['url'] or '空'}）" for r in nourl],
        "designated_city_wards": len(wards),
        "wards_by_city": by_city,
        "others": [],
    }


def item_stats(items, today):
    st = {"open": 0, "upcoming": 0, "ended": 0, "unknown": 0}
    kinds = {}
    for p in items:
        st[p.get("status", "unknown")] = st.get(p.get("status", "unknown"), 0) + 1
        kinds[p.get("basisKind", "none")] = kinds.get(p.get("basisKind", "none"), 0) + 1
    n = len(items) or 1
    return {
        "total": len(items),
        "status": st,
        "basisKind": kinds,
        "deadline_rate": round(sum(1 for p in items if p.get("deadline")) / n, 4),
        "amount_rate": round(sum(1 for p in items if p.get("amountText")) / n, 4),
        "open_with_basis": sum(1 for p in items if p.get("status") == "open" and p.get("basis")),
        "fetched_today": sum(1 for p in items if p.get("fetchedAt") == today.isoformat()),
    }


def main():
    today = datetime.now(JST).date()
    args = sys.argv[1:]
    opt = lambda k: args[args.index(k) + 1] if k in args else None
    all_rows = list(csv.DictReader(open("data/localgov.csv", encoding="utf-8-sig")))
    excluded = excluded_rows(all_rows)
    rows = [r for r in all_rows if r["url"].startswith("http")]
    # 政令市の区は市のサイトの一部なので、市だけを回る
    rows = [r for r in rows if not re.search(r"市 .+区$", r["city"])]
    try:
        old = json.load(open(OUT, encoding="utf-8"))
    except FileNotFoundError:
        old = []
    # 同名の市町村（伊達市・府中市など）があるので、都道府県と組で見分ける
    pkey = lambda p: (p["prefs"][0], p["cities"][0])
    rkey = lambda r: (r["pref"], r["city"].replace(" ", ""))
    known = {pkey(p) for p in old}
    shard = today.toordinal() % SHARDS
    if opt("--only"):
        names = set(opt("--only").split(","))
        todo = [r for r in rows if r["city"].replace(" ", "") in names]
    elif "--all" in args:
        todo = rows
    else:
        todo = [r for r in rows if int(r["lgcode"] or 0) % SHARDS == shard or rkey(r) in known]
    if opt("--limit"):
        todo = todo[: int(opt("--limit"))]
    print(f"{today} 組{shard}: {len(todo)}自治体を巡回する（全{len(rows)}）", file=sys.stderr)

    # 都道府県を交互に並べ、同じ県のサイトへ同時に行くのは2つまでにする。
    # 同じ県の自治体は共通のネットワークや防御装置の裏にあることが多く、一斉に行くと 403 で止められる（東北で確認）。
    by_pref = {}
    for r in todo:
        by_pref.setdefault(r.get("pref", ""), []).append(r)
    todo = [q.pop(0) for _ in range(max(map(len, by_pref.values()), default=0)) for q in by_pref.values() if q]
    pref_sem = {k: threading.Semaphore(2) for k in by_pref}

    results = {}
    def work(lg):
        try:
            with pref_sem.get(lg.get("pref", ""), threading.Semaphore(2)):
                return lg, crawl_site(lg, today)
        except Exception as e:  # 1サイトの失敗で全体を止めない
            print(f"error {lg['city']}: {e}", file=sys.stderr)
            note("例外")
            with _flock:
                CONN.setdefault(rkey(lg), "exception")
            return lg, None
    with ThreadPoolExecutor(32) as ex:
        for lg, items in ex.map(work, todo):
            results[rkey(lg)] = items
    # 一時的な拒否・停止・時間切れで届かなかった自治体を、間をあけて1つずつもう一度試す
    retry = [r for r in todo if CONN.get(rkey(r)) == "final_fail"
             and any(re.search(r"HTTP (403|429|5\d\d)|時間切れ|切断", t) for f in FAILURES if (f["pref"], f["city"].replace(" ", "")) == rkey(r) for t in f["tried"])]
    if retry:
        print(f"再試行: {len(retry)}自治体（{RETRY_WAIT}秒あけてから1つずつ）", file=sys.stderr)
        time.sleep(RETRY_WAIT)
        for r in retry:
            with _flock:
                FAILURES[:] = [f for f in FAILURES if (f["pref"], f["city"].replace(" ", "")) != rkey(r)]
                CONN.pop(rkey(r), None)
            lg, items = work(r)
            results[rkey(lg)] = items
            if items is not None:
                with _flock:
                    if CONN.get(rkey(lg)) == "first_try_ok":
                        CONN[rkey(lg)] = "recovered_by_retry"
            time.sleep(3)
    reached = {c for c, v in results.items() if v is not None}
    found = sum(len(v) for v in results.values() if v)
    # 届いた自治体は今回の結果で置き換える。届かなかった自治体は前回の結果を残す。
    out = [p for p in old if pkey(p) not in reached] + [p for v in results.values() if v for p in v]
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
    conn = {k: 0 for k in ("first_try_ok", "recovered_by_retry", "recovered_by_alt_url", "final_fail", "exception")}
    for v in CONN.values():
        conn[v] = conn.get(v, 0) + 1
    zero = {}
    for v in ZERO.values():
        zero[v] = zero.get(v, 0) + 1
    had = {pkey(p) for p in old}
    lost = sorted(f"{p} {c}" for (p, c) in had if (p, c) in results and results[(p, c)] is None)
    stats = {
        "attempted": len(todo),
        "connection": conn,
        "final_fail_reasons": kinds,
        "reached_zero_items": {"total": sum(zero.values()), "by_reason": zero},
        "lost_since_last": lost,
        "excluded": excluded,
        "items": item_stats(out, today),
    }
    print("接続: " + "、".join(f"{k} {v}" for k, v in conn.items()), file=sys.stderr)
    for k, v in sorted(kinds.items(), key=lambda kv: -kv[1]):
        print(f"  届かない理由 {k}: {v}", file=sys.stderr)
    print(f"届いたが制度0件: {stats['reached_zero_items']}", file=sys.stderr)
    print(f"前回は制度があり今回届かない（前回の結果を残した）: {len(lost)}件 {lost[:50]}", file=sys.stderr)
    print(f"巡回しない行: 計{excluded['total']}（URLなし {len(excluded['no_http_url'])}: {excluded['no_http_url']}、"
          f"政令市の区 {excluded['designated_city_wards']}: {excluded['wards_by_city']}、その他 {excluded['others']}）", file=sys.stderr)
    it = stats["items"]
    print(f"制度 {it['total']}件 受付状況 {it['status']} 根拠の種類 {it['basisKind']} "
          f"締切取得率 {it['deadline_rate']:.1%} 金額取得率 {it['amount_rate']:.1%}", file=sys.stderr)
    json.dump({"date": str(today), "reasons": kinds, "sites": FAILURES, "stats": stats},
              open("data/crawl_failures.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()
