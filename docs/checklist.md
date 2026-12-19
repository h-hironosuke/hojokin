# 確認事項チェックリスト（オーナー作業）

更新日: 2026-12-19 / 優先度: A = 放置すると事故になる / B = 収益化の前に必要 / C = 改善

URLの凡例: 「確認済」= 検索結果で存在を確認したURL。「未確認」= この環境から開けず、URLの形だけ分かっているもの。

## 1. 公開サイトの動作（A・15分）

スマホ実機とPCの両方で開く。

| # | 開くURL | 合格条件 |
|---|---|---|
| 1 | https://hojokin-mu.vercel.app/ | 3秒以内に表示。横スクロールなし |
| 2 | https://hojokin-mu.vercel.app/ | 地域欄に `narakenn` と入力し、候補に「奈良県」が出る |
| 3 | https://hojokin-mu.vercel.app/ | 地域欄に「橿原市」と入力し、候補に「奈良県 橿原市」が出る |
| 4 | https://hojokin-mu.vercel.app/?pref=%E5%A5%88%E8%89%AF%E7%9C%8C&purpose=care | 「奈良県で介護に使える制度 4件」。黄色の枠とメール登録欄が出る |
| 5 | https://hojokin-mu.vercel.app/?pref=%E5%A5%88%E8%89%AF%E7%9C%8C&city=%E6%A9%BF%E5%8E%9F%E5%B8%82&purpose=care | 見出しが「奈良県 橿原市で…」になる |
| 6 | https://hojokin-mu.vercel.app/?who=business&pref=%E6%9D%B1%E4%BA%AC%E9%83%BD&purpose=equipment | 50件前後。締切を過ぎた制度がない |
| 7 | https://hojokin-mu.vercel.app/?who=business&pref=%E7%A6%8F%E5%B2%A1%E7%9C%8C&purpose=energy | 福岡県の制度が上、国の制度が下に並ぶ |
| 8 | https://hojokin-mu.vercel.app/?who=business&pref=%E5%A5%88%E8%89%AF%E7%9C%8C&purpose=it | 奈良県の制度がなくても国の制度が出る |
| 9 | 6のページ | 「公募ページ」を5件開き、Jグランツの該当ページが出る |
| 10 | https://hojokin-mu.vercel.app/?tab=chat | 「老人ホームへの転居で使える給付金はありますか」→ `narakenn` →「有料老人ホーム」。毎回カードが出る |
| 11 | https://hojokin-mu.vercel.app/?tab=chat | 「大阪で飲食店を開業する」。事業者・創業として扱われる |
| 12 | https://hojokin-mu.vercel.app/?tab=chat | 「あああ」。選択肢（個人／事業者）が返る |

## 2. 連絡先の保存（A・5分）

| # | 開くURL | 作業 |
|---|---|---|
| 1 | https://hojokin-mu.vercel.app/?pref=%E5%A5%88%E8%89%AF%E7%9C%8C&purpose=care | 黄色の枠に自分のメールアドレスを入れて登録 |
| 2 | https://supabase.com/dashboard/project/nowtjjowmgimnmwvfdnx/editor | 表 `leads` に行が入っている |
| 3 | https://hojokin-mu.vercel.app/?tab=chat | 「奈良県で介護」と送る |
| 4 | https://supabase.com/dashboard/project/nowtjjowmgimnmwvfdnx/editor | 表 `research_requests` に行が入っている |
| 5 | https://supabase.com/dashboard/project/nowtjjowmgimnmwvfdnx/editor | テスト行を削除 |

## 3. 登録者への約束（A）

画面は「制度が見つかった時点でメールを送ります」と表示している。送信の仕組みは未実装。

- [ ] 通知メールを誰が、何で送るかを決める
- [ ] 決まるまで登録欄を残すか、文言を弱めるかを決める
- [ ] 「次の一歩」の登録者（`kind = offer`）に、いつ何を案内するかを決める
- 登録者の一覧: https://supabase.com/dashboard/project/nowtjjowmgimnmwvfdnx/editor

## 4. 掲載内容の正しさ（A・2〜3時間）

手入力の26件（`data/programs.json`）は公式情報と照合していない。

### 検索で判明した要修正の疑い（先に確認）

| 制度 | 疑い | 確認先 |
|---|---|---|
| 国の住宅省エネ支援事業 | 2026年分は申請予約の期限（11/16）を過ぎた。受付中として出すのは誤りの可能性 | https://www.mlit.go.jp/report/press/content/001992567.pdf （確認済）、公式サイト jutaku-shoene2026.mlit.go.jp |
| IT導入補助金 | 後継の名称が「デジタル化・AI導入補助金」の可能性 | https://mirasapo-plus.go.jp/tag/支援制度 （確認済） |
| 結婚新生活支援事業 | 要件「夫婦とも39歳以下・世帯所得500万円未満」が未記載 | https://www.cfa.go.jp/policies/kokoseido/jidouteate は児童手当。結婚新生活は下表 |
| 補足給付 | 2026年8月に食費・居住費の負担額が改定 | https://www.mhlw.go.jp/content/001673838.pdf （確認済） |
| 高額療養費 | 2025年8月に上限額改定、2026年8月に外来特例見直し | https://www.mhlw.go.jp/content/12401000/001562876.pdf （確認済） |

### 個人向け

| 制度 | 確認する数値 | 確認先 |
|---|---|---|
| 介護保険の住宅改修費 | 上限20万円、支給7〜9割、着工前申請 | https://www.kaigokensaku.mhlw.go.jp/commentary/fee.html （確認済） |
| 高額介護サービス費 | 食費・居住費が対象外 | 同上 |
| 補足給付 | 有料老人ホーム・グループホームが対象外 | 同上 |
| 高額医療・高額介護合算療養費 | 説明文 | https://www.mhlw.go.jp/bunya/shakaihosho/iryouseido01/info02d-29.html （確認済） |
| 高額療養費 | 説明文、限度額適用認定 | https://www.mhlw.go.jp/bunya/iryouhoken/iryouhoken13/dl/100714a.pdf （確認済） |
| 出産育児一時金 | 原則50万円 | https://birth-navi.mhlw.go.jp/support/delivery （確認済） |
| 児童手当 | 3歳未満1.5万円、以降1万円、第3子以降3万円、高校生年代まで | https://www.cfa.go.jp/policies/kokoseido/jidouteate （確認済） |
| 結婚新生活支援事業 | 上限30万円（29歳以下60万円）、年齢・所得要件 | https://lifedesign-information.cfa.go.jp/support-system/ （確認済） |
| 住宅ローン減税 | 控除率0.7%、令和8年度税制改正後の要件 | https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk2_000017.html （確認済） |
| 育児休業給付金 | 67%／50%、上乗せ給付 | https://www.mhlw.go.jp/ で「育児休業給付」を検索（個別URLは未確認） |
| 教育訓練給付金 | 給付率20%〜 | https://www.mhlw.go.jp/ で「教育訓練給付制度」を検索（未確認） |
| 住居確保給付金 | 説明文 | https://www.mhlw.go.jp/ で「住居確保給付金」を検索（未確認） |
| 移住支援金 | 世帯100万円・単身60万円、今年度の継続 | https://www.chisou.go.jp/ で「移住支援金」を検索（未確認） |

### 事業者向け

| 制度 | 確認する点 | 確認先 |
|---|---|---|
| 厚労省の助成金5件（キャリアアップ、人材開発支援、業務改善、両立支援等、トライアル雇用） | 今年度の継続、事前の計画届 | https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/index_00057.html （確認済）、令和8年度パンフレット https://www.mhlw.go.jp/content/11600000/000758206.pdf （確認済） |
| 廃止された助成金がないか | 上の5件が載っていない | https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/haishi.html （確認済） |
| 持続化、IT導入、ものづくり、省力化投資、事業承継・M&A | 今年度の名称と公募、持続化の従業員数要件 | https://mirasapo-plus.go.jp/tag/支援制度 （確認済） |
| 特定創業支援等事業 | 登録免許税の軽減が現行か | https://mirasapo-plus.go.jp/ で検索（未確認） |
| 省エネ設備の補助金 | 今年度の事業名 | https://www.jgrants-portal.go.jp/ で「省エネ」を検索 |

### チャットの回答文（`lib/chat.ts`）

確認ページ: https://hojokin-mu.vercel.app/?tab=chat
- [ ] 「有料老人ホームは補足給付の対象外」
- [ ] 「特養・老健は食費と居住費の軽減がある」
- [ ] 「多くの制度は契約・着工・購入の前に申請が必要」
- [ ] 「持続化補助金は、製造業などは20人以下、商業・サービス業は5人以下」

### Jグランツの244件

- [ ] 10件を抜き取り、金額・締切・対象地域を公募ページと照合: https://hojokin-mu.vercel.app/?who=business&pref=%E6%9D%B1%E4%BA%AC%E9%83%BD&purpose=equipment
- [ ] 目的の分類のずれ: https://hojokin-mu.vercel.app/?who=business&purpose=other_biz
- [ ] 個人向けの混入（例: 川越市住宅改修補助金）: https://hojokin-mu.vercel.app/?who=business&pref=%E5%9F%BC%E7%8E%89%E7%9C%8C&purpose=other_biz
- データ本体: https://github.com/h-hironosuke/hojokin/blob/claude/funny-bell-5hau8a/data/jgrants.json

## 5. 法務（A〜B）

| 項目 | 確認先 |
|---|---|
| Jグランツ APIの利用規約（商用転載、出典表記、アクセス頻度） | https://www.jgrants-portal.go.jp/ の下部リンク。開発者向けは https://developers.digital.go.jp/ （どちらも規約ページの個別URLは未確認） |
| プライバシーポリシーの作成 | 個人情報保護委員会 https://www.ppc.go.jp/ |
| ステマ規制（「PR」表示で足りるか） | 消費者庁 https://www.caa.go.jp/ で「ステルスマーケティング」を検索 |
| 専門家紹介料の適法性 | 行政書士・社労士・弁護士に相談（URLなし） |
| 「補助金ナビ」の商標 | 特許情報プラットフォーム https://www.j-platpat.inpit.go.jp/ |
| 利用規約・免責、運営者情報 | 未作成。作成後にサイトへ掲載 |

## 6. 契約・料金（A）

| 項目 | 確認先 |
|---|---|
| Vercel 無料プランの商用利用可否 | https://vercel.com/docs/plans/hobby 、https://vercel.com/docs/limits/fair-use-guidelines （確認済。本文の該当箇所は未読） |
| Vercel の現在のプランと請求 | https://vercel.com/h-hironosukes-projects/~/settings/billing |
| Supabase 無料プランの停止条件と稼働数上限 | https://supabase.com/pricing |
| Supabase の現在のプラン | https://supabase.com/dashboard/org/vbxfbddtftsynvvamidz/billing |

## 7. アカウント・設定（B）

| 項目 | 開くURL |
|---|---|
| リポジトリの公開設定（現在は公開） | https://github.com/h-hironosuke/hojokin/settings |
| デフォルトブランチ名の変更 | https://github.com/h-hironosuke/hojokin/settings/branches |
| 毎日更新が成功しているか（翌朝5:17以降） | https://github.com/h-hironosuke/hojokin/actions/workflows/collect.yml |
| 手動実行（Run workflow） | 同上 |
| Vercel のデプロイ履歴 | https://vercel.com/h-hironosukes-projects/hojokin/deployments |
| 実行リージョンを東京に変更 | https://vercel.com/h-hironosukes-projects/hojokin/settings/functions |
| 独自ドメインの設定 | https://vercel.com/h-hironosukes-projects/hojokin/settings/domains |
| 環境変数 | https://vercel.com/h-hironosukes-projects/hojokin/settings/environment-variables |
| Supabase のAPIキー | https://supabase.com/dashboard/project/nowtjjowmgimnmwvfdnx/settings/api-keys |

## 8. 事業判断（B）

- [ ] サイト名とドメイン名
- [ ] 制度データの確認者（誰が、週何時間）
- [ ] 個人向けの地域制度を最初に集める自治体
- [ ] 最初に接続する送客先を1つ（引っ越し / リフォーム / 介護施設 / 専門家紹介）
- [ ] ASPへの登録（審査には運営者情報・プライバシーポリシー・一定量の内容が必要）
- [ ] 電気工事・水道工事は、ASP経由か地域業者との直接契約か
- [ ] 目標数値（月間訪問数、登録数、送客数）と期限

## 9. 未実装の機能（C）

- [ ] アクセス解析
- [ ] フォームのスパム対策
- [ ] 郵便番号・現在地からの地域入力
- [ ] 地域×目的の個別ページ（検索流入用）
- [ ] チャットへのLLM接続
- [ ] 個人向けの都道府県・市区町村制度の収集
- [ ] 件数が多い結果の絞り込み
- [ ] cities.htm の中身の確認: http://www.tt.rim.or.jp/~ishato/tiri/cities/cities.htm

---

## 自動検証の結果（2026-12-19）

コンテナ内の Chromium で PC（1366×900）とスマホ（390×844）を操作して確認した。再実行の対象は §1・§2 のうち機械で判定できる項目。

| 項目 | 結果 |
|---|---|
| URL の条件指定で結果が出る（東京都×事業者×設備投資） | 合格 |
| 横スクロールが出ない | 合格 |
| スマホのタップ領域が 44px 以上 | 合格（前回は不合格） |
| 目的タイルを押した後、結果が画面内に入る | 合格 |
| チャット「narakenn」→ 奈良県 | 合格 |
| チャットの質問文が画面内に見える | 合格（前回は不合格） |
| 絞り込み後に「申請の順番」を返す | 合格 |
| チャット →「全件を一覧で見る」で条件を引き継ぐ | 合格 |
| 不正な入力で API が落ちない／巨大な本文・不正なメールを拒否 | 合格 |

機械で判定できない項目（掲載内容の正しさ、公式ページとの照合、法務）は未確認のまま。人が確認する。
