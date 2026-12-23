"""crawl_local.judge の表形式テスト。python3 -m unittest discover tests/py"""
import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts"))
import crawl_local as cl  # noqa: E402

TODAY = date(2026, 12, 20)

CASES = [
    # (名前, 本文, 期待する項目)
    ("札幌・木造住宅耐震改修（受付終了）",
     "令和8年度 札幌市木造住宅耐震改修工事等補助制度。補助金の申請受付は令和8年9月11日（金曜日）をもって終了しました。多数のお申込みありがとうございました。",
     {"status": "ended", "basisKind": "ended_notice", "fiscalYear": 2026, "deadline": "2026-09-11"}),
    ("横浜・既存住宅断熱改修（最終締切）",
     "令和8年度 横浜市既存住宅省エネ改修補助事業。申請受付期間：令和8年5月7日（木曜日）から令和9年1月31日（日曜日）まで。予算の範囲内で先着順に受け付けます。工事完了後に実績報告を提出してください。",
     {"status": "open", "deadline": "2027-01-31", "startAt": "2026-05-07", "basisKind": "period"}),
    ("横浜・複数回締切（最終締切を採る）",
     "第1回締切：2026年7月31日。第2回締切：2026年10月30日。最終締切：2027年1月31日（必着）。",
     {"status": "open", "deadline": "2027-01-31"}),
    ("仙台・結婚新生活支援（条件別締切）",
     "仙台市結婚新生活支援事業。申請期限：令和8年12月31日（木曜日）まで。ただし、令和8年12月に婚姻した世帯は令和9年1月31日（日曜日）まで申請できます。",
     {"status": "open", "deadline": "2026-12-31",
      "conditionalDeadlines": [{"deadline": "2027-01-31"}]}),
    ("日付なし", "住宅のリフォーム費用の一部を補助します。対象者や申請方法は担当課へお問い合わせください。",
     {"status": "unknown", "basisKind": "none", "deadline": None}),
    ("令和7年度・日付なし", "令和7年度 生ごみ処理機購入費補助金のご案内。対象者は市内在住の方です。",
     {"status": "unknown", "basisKind": "fiscal_year_only", "fiscalYear": 2025}),
    ("受付終了のあと二次募集",
     "一次募集の受付は終了しました。二次募集を行います。二次募集の受付期間：令和8年12月1日から令和9年1月29日まで。",
     {"status": "open", "basisKind": "reopened", "deadline": "2027-01-29", "startAt": "2026-12-01"}),
    ("工事完了期限と申請期限",
     "申請期限：令和8年12月26日（土曜日）まで。工事完了期限：令和9年2月末日まで。",
     {"status": "open", "deadline": "2026-12-26", "completionDeadline": "2027-02-28"}),
    ("工事完了期限（月末）",
     "工事完了期限は令和9年2月末、申請期限は令和8年12月26日です。",
     {"deadline": "2026-12-26", "completionDeadline": "2027-02-28"}),
    ("過ぎた締切", "申請期限：令和8年10月30日（金曜日）必着", {"status": "ended", "deadline": "2026-10-30", "basisKind": "deadline"}),
    ("これから始まる", "受付期間 令和9年4月1日～令和9年6月30日", {"status": "upcoming", "startAt": "2027-04-01"}),
    ("西暦スラッシュ", "申請期間：2026/4/1～2027/3/31", {"status": "open", "deadline": "2027-03-31"}),
    ("西暦ドット", "申込期限 2027.2.15 まで", {"status": "open", "deadline": "2027-02-15"}),
    ("年のない日付は年度から", "令和8年度 申請期間：4月1日から翌年2月26日まで", {"status": "open", "deadline": "2027-02-26", "startAt": "2026-04-01"}),
    ("年のない1〜3月は翌年", "令和8年度の補助です。申請期限：3月13日（金曜日）", {"status": "open", "deadline": "2027-03-13"}),
    ("全角数字・元年", "受付期間：令和元年５月７日～令和元年１２月２７日", {"status": "ended", "deadline": "2019-12-27"}),
    ("漢数字", "申請期限 令和九年一月二十九日まで", {"status": "open", "deadline": "2027-01-29"}),
    ("予算上限で終了", "申請額が予算額に達したため、受付を終了しました。", {"status": "ended", "basisKind": "ended_notice"}),
    ("随時受付だけでは公募中にしない", "令和8年度 随時受け付けています。", {"status": "unknown"}),
    ("更新日だけは締切にしない", "更新日：2026年12月1日 補助制度のお知らせ", {"status": "unknown", "deadline": None}),
    ("表から読む", cl.flatten_tables("<table><tr><th>受付期間</th><td>令和8年6月1日～令和9年2月27日</td></tr></table>"),
     {"status": "open", "deadline": "2027-02-27", "basisKind": "period"}),
    ("dlから読む", cl.flatten_tables("<dl><dt>申請期限</dt><dd>2027年1月15日</dd></dl>"),
     {"status": "open", "deadline": "2027-01-15"}),
]


class JudgeTest(unittest.TestCase):
    def test_cases(self):
        for name, text, want in CASES:
            with self.subTest(name):
                got = cl.judge(text, TODAY)
                for k, v in want.items():
                    if k == "conditionalDeadlines":
                        self.assertEqual([c["deadline"] for c in got[k]], [c["deadline"] for c in v], got)
                        self.assertTrue(all("婚姻" in c["condition"] for c in got[k]), got)
                    else:
                        self.assertEqual(got[k], v, f"{k}: {got}")
                if got["status"] in ("open", "upcoming", "ended") and got["basisKind"] != "ended_notice":
                    self.assertTrue(got["basis"], got)
                self.assertLessEqual(len(got["basis"] or ""), 160)

    def test_never_open_without_basis(self):
        for name, text, _ in CASES:
            got = cl.judge(text, TODAY)
            if got["status"] == "open":
                self.assertTrue(got["basis"] and got["deadline"], name)


if __name__ == "__main__":
    unittest.main()


class FalseDeadlineTest(unittest.TestCase):
    """公式照合（2026-12-20）で見つかった、締切でない日付を締切と読んだ例。"""

    CASES = [
        ("年齢の上限", "助成対象となる方 0歳～18歳まで（18歳に達する日以後の最初の3月31日まで）のこども"),
        ("保険証の有効期限", "例:発行済みの健康保険証（令和7年12月1日まで利用可能）、資格確認書"),
        ("更新日と制度の変更", "ページID:0003504 2026年4月1日更新 令和8年4月1日から、申請期限が「治療終了日の翌日から1年以内」となっています"),
        ("制度名に付いた期間", "寡婦医療費助成制度【令和9年3月31日まで】 障害者医療費"),
        ("年末年始の閉庁", "年末年始の閉庁 令和8年12月29日から令和9年1月3日まで"),
        ("保守点検の対象期間", "当該年度（4月1日から翌年度の3月31日まで）に行った保守点検及び清掃に要した額の領収書の写し"),
    ]

    def test_not_deadline(self):
        for name, text in self.CASES:
            with self.subTest(name):
                r = cl.judge(text, TODAY)
                self.assertIsNone(r["deadline"], r)
                self.assertNotEqual(r["status"], "open", r)


class SecondCheckTest(unittest.TestCase):
    """2回目の公式照合（2026-12-20、別の無作為131件）で見つかった誤り。"""

    def test_conditional_end_is_not_ended(self):
        for text in [
            "申請締切 随時募集（ただし、予算が無くなり次第受付を終了します。）",
            "補助金は、予算の範囲内で交付いたしますので、予定数量に達しましたら受付を終了します。",
            "対象期間 令和6年4月1日から令和9年3月31日まで。※本補助金は、予算の範囲内での交付となり、年度途中で受付を終了する場合があります。",
        ]:
            with self.subTest(text):
                self.assertNotEqual(cl.judge(text, TODAY)["status"], "ended")

    def test_example_date_is_not_deadline(self):
        r = cl.judge("購入日の翌日から起算して1年以内に申請してください。 例:令和7年10月15日に購入した場合、令和8年10月15日まで申請が可能です。", TODAY)
        self.assertNotEqual(r["status"], "ended", r)

    def test_completion_date_is_not_deadline(self):
        r = cl.judge("申請期間 令和8年6月1日から令和9年1月29日まで 注意:令和9年2月26日までに工事を完了すること。", TODAY)
        self.assertEqual(r["deadline"], "2027-01-29", r)


class RollingDeadlineTest(unittest.TestCase):
    """人ごとに期限が決まる制度は受付中。ただし固定の締切や古い年度があれば受付中にしない。"""

    def test_open(self):
        for text in ["がん患者ウイッグ購入日の翌日から起算して1年以内に申請してください。",
                     "申請期限 治療が終了した日から起算して6か月以内"]:
            with self.subTest(text):
                r = cl.judge(text, TODAY)
                self.assertEqual(r["status"], "open", r)
                self.assertTrue(r["rollingDeadline"])

    def test_not_open(self):
        for text in ["治療の終了日から1年以内で 令和8年2月20日までに申請してください。",
                     "令和5年度 購入日から1年以内に申請してください。",
                     "転入から1年以内の方が対象です。",
                     "購入日から1年以内に申請してください。受付を終了しました。"]:
            with self.subTest(text):
                self.assertNotEqual(cl.judge(text, TODAY)["status"], "open")
