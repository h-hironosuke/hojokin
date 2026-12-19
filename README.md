# 補助金ナビ

地域と目的を選ぶだけで、使える補助金・助成金を一覧で返すサイト。設計は `docs/design.md`。

## 動かす

```bash
npm install
npm run dev
```

```bash
npm test
```

## 構成

- `app/` 画面（選んで探す / 相談して探す）とAPI（`/api/chat`, `/api/lead`）
- `lib/` 地域の読み取り、制度の検索、チャットの応答規則、保存
- `data/` 自治体マスタ、制度、送客先
- `scripts/build_municipalities.py` 自治体マスタの生成
- `supabase/schema.sql` 連絡先と調査依頼の保存先

## 保存先

`SUPABASE_URL` と `SUPABASE_KEY`（anonキー）を設定すると Supabase に保存する。DBは追加のみ許可し、読み取りは管理画面から行う。未設定なら `.data/` にJSON Linesで保存する（開発用。Vercel上では使えない）。

## 制度データ

- `data/programs.json` 手入力の国の制度（26件）。`verifiedAt` が空で、公式情報との照合が済んでいない。
- `data/jgrants.json` Jグランツの公開APIから取得した受付中の補助金。`python3 scripts/collect_jgrants.py` で更新する。
- `.github/workflows/collect.yml` が毎日 5:17（日本時間）に収集し、差分があればコミットする。定期実行はデフォルトブランチでのみ動く。

## 現状の制約

- 個人向けの都道府県・市区町村の制度は未収集。
- Jグランツは事業者向けが中心で、掲載のある都道府県に偏りがある。
- 送客先は提携前。クリックで連絡先を受け付けるだけ。
- Jグランツのデータ利用は、同APIの利用規約の確認が必要。
