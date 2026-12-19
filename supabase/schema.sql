-- 段階1で使う保存先。サービスロールキーからのみ書き込む。RLSを有効にし、公開ポリシーは作らない。
create table if not exists leads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  contact text not null,
  kind text not null,            -- notify: 制度の通知 / offer: 見積もり・紹介の希望
  offer_id text,
  audience text,
  pref text,
  city text,
  purpose text
);
create table if not exists research_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  audience text not null,
  pref text not null,
  city text,
  purpose text not null,
  source text not null           -- chat / finder
);
alter table leads enable row level security;
alter table research_requests enable row level security;
