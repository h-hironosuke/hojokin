"""Jグランツ（デジタル庁）の公開APIから、受付中の補助金を取得して data/jgrants.json に書く。
使い方: python3 scripts/collect_jgrants.py
標準ライブラリだけで動く。毎日の実行を想定。
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

API = "https://api.jgrants-portal.go.jp/exp/v1/public/subsidies"
OUT = "data/jgrants.json"
JST = timezone(timedelta(hours=9))
KEYWORDS = ["補助金", "助成金", "支援", "事業", "給付", "奨励金",
            # 上の語に当たらない題名の制度を拾う（2文字以上でないとAPIが受け付けない）
            "交付", "申請", "導入", "促進", "制度", "利子", "研究", "対策", "費用"]
CLOSED_DAYS = 730  # 受付終了から何日までの公募を載せるか（毎年の公募が多く、2年分あると次回に備えやすい）
# 新規の申請ではない受付（交付後の手続き、練習用）は載せない
SKIP_TITLE = re.compile(r"報告|届|実績|精算|請求|変更申請|取下|撤回|練習|交付申請|共同申請|テスト")
# 目的の判定。題名と概要の語で採点し、上位2つまでを採る。
PURPOSE_WORDS = {
    "startup": r"創業|起業|開業|事業承継|承継|スタートアップ|Ｍ＆Ａ|M&A",
    "sales": r"販路|海外展開|輸出|展示会|商談|ブランド|観光|誘客|インバウンド|逸品",
    "employment": r"雇用|採用|人材|賃上げ|賃金|働き方|職場環境|奨学金返還|研修|育児休業|女性の活躍",
    "it": r"IT|ＩＴ|DX|ＤＸ|デジタル|サイバー|システム導入|AI|ＡＩ|キャッシュレス",
    "energy": r"省エネ|脱炭素|CO2|ＣＯ２|再エネ|再生可能|GX|ＧＸ|太陽光|蓄電|ZEB|ＺＥＢ|燃料電池|電気自動車|EV|ＥＶ|水素",
    "equipment": r"設備|機器|機械|導入|整備|省力化|生産性",
}
# 個人が申請者になる制度
INDIVIDUAL = re.compile(r"住宅.{0,6}(改修|リフォーム|取得|耐震|新築)|(改修|リフォーム|耐震).{0,6}住宅|三世代|移住.{0,4}(支援|補助)")
PREFS = "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split()
MUNICIPALITIES = json.load(open("data/municipalities.json", encoding="utf-8"))


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"Accept": "application/json"}), timeout=60) as r:
                return json.load(r)
        except Exception as e:  # 一時的な失敗は間隔を空けて再試行する
            if i == tries - 1:
                raise
            print(f"retry {url[-40:]}: {e}", file=sys.stderr)
            time.sleep(2 * (i + 1))


def plain(detail_html):
    t = html.unescape(re.sub(r"<[^>]+>", " ", detail_html or ""))
    return re.sub(r"\s+", " ", t).strip()


def summary_of(d, body):
    s = (d.get("subsidy_catch_phrase") or "").strip()
    if not s:
        s = re.sub(r"^[■◆●【]?\s*(目的・概要|事業概要|概要|目的)[】]?\s*[:：]?\s*", "", body)
        m = re.match(r"(.{20,110}?。)", s)
        s = m.group(1) if m else s[:100] + ("…" if len(s) > 100 else "")
    return s


def purposes_of(title, body):
    text = title * 3 + body[:400]  # 題名の語を重く見る
    scores = {p: len(re.findall(rx, text)) for p, rx in PURPOSE_WORDS.items()}
    if not re.search(PURPOSE_WORDS["startup"], title + body[:200]):
        scores["startup"] = 0
    top = sorted((p for p, s in scores.items() if s > 0), key=lambda p: -scores[p])[:2]
    return top or ["other_biz"]


def yen(limit):
    if limit >= 100_000_000:
        oku = limit / 100_000_000
        return f"上限{oku:,.1f}億円".replace(".0億", "億")
    if limit >= 10_000:
        return f"上限{limit / 10000:,.0f}万円"
    return f"上限{limit:,}円"


def amount_of(d):
    parts = []
    if d.get("subsidy_max_limit"):
        parts.append(yen(d["subsidy_max_limit"]))
    rate = re.sub(r"\s+", "", d.get("subsidy_rate") or "")
    if re.fullmatch(r"(定額|[0-9０-９／/分の~〜、・以内%％]{1,12})", rate):
        parts.append(f"補助率 {rate}")
    return "、".join(parts) or None


def cities_in(text, prefs):
    """文中の市区町村名を自治体マスタと照合する。県が分かっていれば2文字の名前も拾う。"""
    hits = []
    for m in MUNICIPALITIES:
        if prefs and m["pref"] not in prefs:
            continue
        name = m["short"]
        if len(name) >= (2 if prefs else 3) and name in text:
            hits.append(m)
    longest = max((len(m["short"]) for m in hits), default=0)
    return [m for m in hits if len(m["short"]) == longest]  # 「郡山市」より「大和郡山市」を採る


def area_of(d):
    areas = [a.strip() for a in (d.get("target_area_search") or "").split("/")]
    prefs = [a for a in areas if a in PREFS]
    national = "全国" in areas or len(prefs) == len(PREFS)
    detail = (d.get("target_area_detail") or "").strip()
    head = f"{d.get('title') or ''} {d.get('institution_name') or ''}"
    exclude = []
    m = re.search(r"[（(]?([^（()）]{2,12}?)(?:を除く|以外)", detail)
    if m:
        exclude = [c["name"] for c in cities_in(m.group(1), prefs)]
        detail = ""
    hits = cities_in(head, [] if national else prefs) or cities_in(detail, prefs)
    if len({h["pref"] for h in hits}) == 1 and len(hits) <= 3:
        return {"level": "municipality", "prefs": [hits[0]["pref"]], "cities": [h["name"] for h in hits], "excludeCities": []}
    if national:
        return {"level": "national", "prefs": [], "cities": [], "excludeCities": []}
    return {"level": "prefecture", "prefs": prefs, "cities": [], "excludeCities": exclude}


def convert(d, today):
    title = d["title"].strip()
    body = plain(d.get("detail"))
    end = None
    start = None
    if d.get("acceptance_start_datetime"):
        start = datetime.fromisoformat(d["acceptance_start_datetime"].replace("Z", "+00:00")).astimezone(JST).date().isoformat()
    if d.get("acceptance_end_datetime"):
        end = datetime.fromisoformat(d["acceptance_end_datetime"].replace("Z", "+00:00")).astimezone(JST).date().isoformat()
    area = area_of(d)
    individual = bool(INDIVIDUAL.search(title)) and not re.search(r"事業者|法人|企業", title)
    return {
        "id": "jg-" + d["id"],
        "name": title,
        "audience": "individual" if individual else "business",
        "level": area["level"],
        "purposes": ["reform"] if individual else purposes_of(title, body),
        "summary": summary_of(d, body),
        "amountText": amount_of(d),
        "caution": "",
        "agency": (d.get("institution_name") or "").strip() or "Jグランツ掲載",
        "officialUrl": d.get("front_subsidy_detail_page_url") or f"https://www.jgrants-portal.go.jp/subsidy/{d['id']}",
        "window": "Jグランツから電子申請",
        "verifiedAt": None,
        "fetchedAt": today,
        "source": "jgrants",
        "prefs": area["prefs"],
        "cities": area["cities"],
        "excludeCities": area["excludeCities"],
        "deadline": end,
        "startAt": start,
        "employees": None if "制約なし" in (d.get("target_number_of_employees") or "制約なし") else d.get("target_number_of_employees"),
    }


def main():
    now = datetime.now(JST)
    today = now.date().isoformat()
    far = (now + timedelta(days=365 * 3)).date().isoformat()
    found, skipped = {}, 0
    for kw in KEYWORDS:
        q = urllib.parse.urlencode({"keyword": kw, "sort": "acceptance_end_datetime", "order": "ASC", "acceptance": "1"})
        for row in get(f"{API}?{q}")["result"]:
            if SKIP_TITLE.search(row["title"]):
                skipped += 1
            else:
                found[row["id"]] = row
    # 直近2年に受付を終えた公募も取る。次回の公募に備える人に見せる。
    since = (now - timedelta(days=CLOSED_DAYS)).isoformat()
    closed, upcoming = {}, {}
    for kw in KEYWORDS:
        q = urllib.parse.urlencode({"keyword": kw, "sort": "acceptance_end_datetime", "order": "DESC", "acceptance": "0"})
        for row in get(f"{API}?{q}")["result"]:
            end = row.get("acceptance_end_datetime") or ""
            start = row.get("acceptance_start_datetime") or ""
            if row["id"] not in found and today < start[:10] and not SKIP_TITLE.search(row["title"]):
                upcoming[row["id"]] = row  # これから受付が始まる公募は受付中と並べて出す（startAt つき）
                continue
            if row["id"] in found or SKIP_TITLE.search(row["title"]) or not (since[:10] <= end[:10] <= today):
                continue
            closed[row["id"]] = row
    found.update(upcoming)
    print(f"一覧 受付中{len(found) - len(upcoming)}件・受付前{len(upcoming)}件（題名で除外 {skipped}件）、直近{CLOSED_DAYS}日の受付終了{len(closed)}件。詳細を取得する", file=sys.stderr)
    open_ids = set(found)
    found.update(closed)

    with ThreadPoolExecutor(6) as ex:
        def detail(i):
            try:
                return get(f"{API}/id/{i}")["result"][0]
            except Exception as e:  # 1件の失敗で全体を止めない
                print(f"skip {i}: {e}", file=sys.stderr)
                return None
        details = [d for d in ex.map(detail, found) if d]
    out, seen, far_n, dup_n = [], set(), 0, 0
    converted = []
    for d in details:
        p = convert(d, today)
        if d["id"] not in open_ids:
            # 受付終了分は締切を lastDeadline に移す。検索では末尾に出す。
            p["status"], p["lastDeadline"], p["deadline"] = "ended", p["deadline"], None
        converted.append(p)
    # 受付中を先に処理し、同名の受付終了分は重複として落とす
    for p in sorted(converted, key=lambda p: (p.get("status") == "ended", p["deadline"] or "9999", "-" + (p.get("lastDeadline") or ""), p["id"])):
        if p["deadline"] and p["deadline"] > far:  # 締切が3年以上先の受付は、採択後の手続き用が大半
            far_n += 1
            continue
        # 回次・枝番・管轄だけが違う同名の受付は1件にまとめる
        key = re.sub(r"[0-9０-９①-⑳➀-➉]+|[（(【［\[].*?[）)】］\]]|第.{1,3}[回次]|\s", "", p["name"]) + "|" + ",".join(p["prefs"])
        if key in seen:
            dup_n += 1
            continue
        seen.add(key)
        out.append(p)
    print(f"締切3年超を除外 {far_n}件、重複を除外 {dup_n}件", file=sys.stderr)

    try:
        before = len(json.load(open(OUT, encoding="utf-8")))
    except FileNotFoundError:
        before = 0
    if len(out) < before * 0.6 and "--force" not in sys.argv:
        sys.exit(f"{len(out)}件は前回 {before}件の60%未満。APIの不調を疑い、上書きしない（--force で強制）")
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(out)}件を {OUT} に書いた（前回 {before}件）", file=sys.stderr)


if __name__ == "__main__":
    main()
