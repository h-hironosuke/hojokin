"""自治体マスタを生成する。入力: geolonia/japanese-addresses の api/ja.json。
使い方: python3 scripts/build_municipalities.py ja.json data/municipalities.json
"""
import json
import sys

src, dst = sys.argv[1], sys.argv[2]
raw = json.load(open(src, encoding="utf-8"))
out = []
for pref, cities in raw.items():
    for name in cities:
        short = name
        # 「余市郡仁木町」は「仁木町」でも引けるよう短縮名を持つ。
        # 郡山市・蒲郡市など「郡」を含む市名は分割しない。
        if "郡" in name and name[-1] in "町村":
            short = name.split("郡", 1)[1]
        out.append({"pref": pref, "name": name, "short": short})
json.dump(out, open(dst, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "件")
