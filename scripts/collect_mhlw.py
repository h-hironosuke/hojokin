"""厚生労働省の助成金・給付金を集め、data/mhlw.json に書く。

- 事業者向け: 「雇用関係助成金」の一覧ページから各助成金のページをたどる。
- 個人向け: 教育訓練給付など、働く人が直接受け取る給付の案内ページ。
- 取得の作法（1秒間隔、robots.txt、題名と金額などの事実のみ）は crawl_local.py と同じ。
使い方: python3 scripts/collect_mhlw.py [--force]
"""
import hashlib
import json
import re
import sys
import urllib.parse
import urllib.robotparser
from datetime import datetime

sys.path.insert(0, "scripts")
from crawl_local import JST, SKIP_RX, amount_of, deadline_of, fetch, links, text_of  # noqa: E402

OUT = "data/mhlw.json"
HOST = "www.mhlw.go.jp"
INDEX = [
    "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/index_00057.html",
    "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/zigyonushi/index_00051.html",
    "https://www.mhlw.go.jp/seisakunitsuite/joseikin_shoureikin/index.html",
]
INDIVIDUAL = [
    "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/jinzaikaihatsu/kyouiku.html",
    "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyushokusha_shien/index.html",
    "https://www.hellowork.mhlw.go.jp/insurance/insurance_education.html",
    "https://www.hellowork.mhlw.go.jp/insurance/insurance_continue.html",
    "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000135090_00001.html",  # 育児休業等給付
]
COURSE_RX = re.compile(r"(助成金|奨励金)[（(].{2,30}コース[）)]")
HUB_TITLE = re.compile(r"^(事業主の方のための雇用関係助成金|各種助成金・奨励金等の制度|雇用関係助成金)$")
NAME_RX = re.compile(r"助成金|奨励金|給付金|給付|支援金")
SKIP = re.compile(SKIP_RX.pattern + r"|パンフレット|申請書|リーフレット|手続|Q&A|事例|動画|お知らせ|改正|変更|ページ$|審査|不正")
INDIV_RX = re.compile(r"教育訓練給付|求職者支援|職業訓練受講給付|育児休業給付|介護休業給付|高年齢雇用継続|再就職手当|就業促進")
PURPOSE = [("it", r"IT|DX|デジタル"), ("equipment", r"設備|機械|生産性|業務改善"), ("startup", r"創業|起業")]
MAX_PAGES = 120


_robots = {}


def get(url):
    """robots.txt が許すページだけ取り、本文を返す。"""
    host = urllib.parse.urlsplit(url).netloc
    if host not in _robots:
        rp = urllib.robotparser.RobotFileParser(f"https://{host}/robots.txt")
        try:
            rp.read()
        except Exception:
            rp = None
        _robots[host] = rp
    rp = _robots[host]
    if rp is not None and not rp.can_fetch("hojokin-navi-crawler", url):
        print("robots.txt により取得しない:", url)
        return None
    got = fetch(url)
    return got[1] if got else None


def title_of(page):
    for rx in (r"(?is)<h1[^>]*>(.*?)</h1>", r"(?is)<title>(.*?)</title>"):
        m = re.search(rx, page)
        if m:
            t = re.split(r"\s*[|｜]\s*", text_of(m.group(1)))[0]
            t = re.sub(r"^(雇用・労働|健康・医療|福祉・介護|子ども・子育て)\s+", "", t)
            if t:
                return t[:80]
    return None


NOISE = re.compile(r"JavaScript|について(紹介|掲載)して|｜厚生労働省|\[PDF|［PDF|ページです|Adobe|ホーム >|以下の詳細|電子申請|リーフレット|ご注意|FAQ|特例については|特設ページ|脆弱性|停止|変更になります|^[○●※・「（(]|^(令和|平成)|^20[0-9]{2}年")
EXPLAIN = re.compile(r"(助成|支給|給付|支援)[^。]*。|事業主[^。]*。")


def summary_of(page, title):
    m = re.search(r'(?is)<meta\s+name=["\']description["\']\s+content=["\']([^"\']{20,})', page)
    if m and not NOISE.search(m.group(1)):
        return text_of(m.group(1))[:140]
    body = re.sub(r"(?is)<(header|nav|footer|aside|noscript)[^>]*>.*?</\1>", " ", page)
    for p in re.findall(r"(?is)<p[^>]*>(.*?)</p>", body):
        t = text_of(p)
        if len(t) >= 30 and not NOISE.search(t) and EXPLAIN.search(t) and "Copyright" not in t:
            return t[:140]
    return ""


def amount_ok(a):
    """1人1日あたりの額（1万円未満）や桁の崩れた額は、上限額と誤解させるため載せない。"""
    if not a:
        return None
    m = re.search(r"上限([0-9.,]+)(億|万)?円", a)
    if m and (not m.group(2) or re.search(r"\.[0-9]{2,}", m.group(1))):
        a = re.sub(r"上限[^、]*(、)?", "", a).strip()
    return a or None


def item(url, page, today, force_individual=False):
    title = title_of(page)
    if not title or not NAME_RX.search(title) or SKIP.search(title) or HUB_TITLE.search(title):
        return None
    body = text_of(re.sub(r"(?is)<(header|nav|footer|aside)[^>]*>.*?</\1>", " ", page))
    individual = force_individual or bool(INDIV_RX.search(title))
    purposes = ["work_study"] if individual else ["employment"] + [p for p, rx in PURPOSE if re.search(rx, title)][:1]
    return {
        "id": "mhlw-" + hashlib.sha1(url.encode()).hexdigest()[:12],
        "name": title,
        "audience": "individual" if individual else "business",
        "level": "national",
        "purposes": purposes,
        "summary": summary_of(page, title),
        "amountText": amount_ok(amount_of(body[:6000])),
        "deadline": deadline_of(body, today),
        "caution": None if individual else "雇用保険の適用事業主が対象。計画の提出が先に必要なコースが多い。",
        "agency": "厚生労働省",
        "officialUrl": url,
        "window": "ハローワーク" if individual else "都道府県労働局、ハローワーク",
        "verifiedAt": None,
        "source": "mhlw",
        "fetchedAt": today.isoformat(),
    }


def main():
    today = datetime.now(JST).date()
    found, seen = {}, set()
    queue = []
    for idx in INDEX:
        page = get(idx)
        if not page:
            print("一覧に届かない:", idx)
            continue
        seen.add(idx)
        for url, text in links(idx, page, HOST):
            if NAME_RX.search(text) and not SKIP.search(text) and url not in seen:
                seen.add(url)
                queue.append((url, False))
    queue += [(u, True) for u in INDIVIDUAL]
    for url, indiv in queue:  # たどる途中で queue が伸びる
        page = get(url)
        if not page:
            continue
        if not indiv:
            # 助成金のページから、一覧に載っていないコース別のページをたどる
            for u2, t2 in links(url, page, HOST):
                if COURSE_RX.search(t2) and not SKIP.search(t2) and u2 not in seen and len(queue) < MAX_PAGES:
                    seen.add(u2)
                    queue.append((u2, False))
        it = item(url, page, today, indiv)
        if it and it["name"] not in {x["name"] for x in found.values()}:
            found[it["id"]] = it
    items = sorted(found.values(), key=lambda x: (x["audience"], x["name"]))
    try:
        old = json.load(open(OUT, encoding="utf-8"))
    except (OSError, ValueError):
        old = []
    if len(items) < max(10, len(old) * 0.6) and "--force" not in sys.argv:
        print(f"取得 {len(items)} 件は少なすぎるため上書きしない（前回 {len(old)} 件）")
        return
    print("取得したページ", len(queue[:MAX_PAGES]))
    json.dump(items, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"厚労省 {len(items)} 件（個人 {sum(x['audience'] == 'individual' for x in items)}）")


if __name__ == "__main__":
    main()
