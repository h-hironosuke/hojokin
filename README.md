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

`SUPABASE_URL` と `SUPABASE_SERVICE_ROLE_KEY` を設定すると Supabase に保存する。未設定なら `.data/` にJSON Linesで保存する（開発用。Vercel上では使えない）。

## 現状の制約

- 制度は国の26件のみ。全件 `verifiedAt` が空で、公式情報との照合が済んでいない。
- 都道府県・市区町村の制度は未収集。
- 送客先は提携前。クリックで連絡先を受け付けるだけ。
