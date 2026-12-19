"""Jグランツ（デジタル庁）の公開APIから、受付中の補助金を取得して data/jgrants.json に書く。
使い方: python3 scripts/collect_jgrants.py
標準ライブラリだけで動く。週1回以上の実行を想定。
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

API = "https://api.jgrants-portal.go.jp/exp/v1/public/subsidies"
KEYWORDS = ["補助金", "助成金", "支援", "事業", "給付", "奨励金"]
# 交付後の報告・届出など、新規の申請ではない受付は載せない
SKIP_TITLE = re.compile(r"報告|届|実績|精算|請求|変更申請|取下|撤回")
PURPOSE_MAP = [
    ("新たな事業", "startup"), ("引き継ぎ", "startup"), ("販路", "sales"),
    ("人材育成", "employment"), ("雇用", "employment"),
    ("設備整備", "equipment"), ("エコ", "energy"),
]
PREFS = "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split()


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


def text_of(detail_html, limit=120):
    t = html.unescape(re.sub(r"<[^>]+>", " ", detail_html or ""))
    t = re.sub(r"\s+", " ", t).strip()
    return t[:limit] + ("…" if len(t) > limit else "")


def purposes_of(d):
    use = d.get("use_purpose") or ""
    title = d.get("title") or ""
    out = [p for key, p in PURPOSE_MAP if key in use]
    if re.search(r"IT|ＩＴ|DX|ＤＸ|デジタル|サイバー", title):
        out.append("it")
    if re.search(r"省エネ|脱炭素|CO2|ＣＯ２|再エネ|GX", title):
        out.append("energy")
    return sorted(set(out)) or ["other_biz"]


def amount_of(d):
    parts = []
    limit = d.get("subsidy_max_limit")
    if limit:
        parts.append(f"上限{limit / 10000:,.0f}万円" if limit >= 10000 else f"上限{limit:,}円")
    rate = (d.get("subsidy_rate") or "").strip()
    if rate and len(rate) <= 40:
        parts.append(f"補助率 {rate}")
    return "、".join(parts) or None


def convert(d, today):
    areas = [a.strip() for a in (d.get("target_area_search") or "").split("/")]
    prefs = [a for a in areas if a in PREFS]
    national = "全国" in areas or len(prefs) == len(PREFS)
    end = (d.get("acceptance_end_datetime") or "")[:10] or None
    area_detail = (d.get("target_area_detail") or "").strip() or None
    return {
        "id": "jg-" + d["id"],
        "name": d["title"].strip(),
        "audience": "business",
        "level": "national" if national else ("municipality" if area_detail and len(prefs) == 1 and re.search(r"[市区町村]", area_detail) else "prefecture"),
        "purposes": purposes_of(d),
        "summary": (d.get("subsidy_catch_phrase") or "").strip() or text_of(d.get("detail")),
        "amountText": amount_of(d),
        "caution": f"受付締切 {end}" if end else "受付期間は公式ページで確認",
        "agency": (d.get("institution_name") or "").strip() or "Jグランツ掲載",
        "officialUrl": d.get("front_subsidy_detail_page_url") or f"https://www.jgrants-portal.go.jp/subsidy/{d['id']}",
        "window": "Jグランツから電子申請",
        "verifiedAt": today,
        "source": "jgrants",
        "prefs": [] if national else prefs,
        "areaDetail": None if national else area_detail,
        "deadline": end,
        "employees": d.get("target_number_of_employees"),
    }


def main():
    today = date.today().isoformat()
    found = {}
    for kw in KEYWORDS:
        q = urllib.parse.urlencode({"keyword": kw, "sort": "acceptance_end_datetime", "order": "ASC", "acceptance": "1"})
        for row in get(f"{API}?{q}")["result"]:
            if not SKIP_TITLE.search(row["title"]):
                found[row["id"]] = row
    print(f"一覧 {len(found)}件。詳細を取得する", file=sys.stderr)

    def detail(i):
        return get(f"{API}/id/{i}")["result"][0]

    with ThreadPoolExecutor(4) as ex:
        details = list(ex.map(detail, found))
    out = sorted((convert(d, today) for d in details), key=lambda p: (p["deadline"] or "9999", p["id"]))
    json.dump(out, open("data/jgrants.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(out)}件を data/jgrants.json に書いた", file=sys.stderr)


if __name__ == "__main__":
    main()
