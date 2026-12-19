-- 連絡先と調査依頼の保存先。公開キー（anon）には追加だけを許可し、読み取りは許可しない。
create table if not exists public.leads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  contact text not null check (char_length(contact) between 5 and 200),
  kind text not null check (kind in ('notify','offer')),  -- notify: 制度の通知 / offer: 見積もり・紹介の希望
  offer_id text check (char_length(offer_id) <= 100),
  audience text check (audience in ('individual','business')),
  pref text check (char_length(pref) <= 100),
  city text check (char_length(city) <= 100),
  purpose text check (char_length(purpose) <= 100)
);
create table if not exists public.research_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  audience text not null check (audience in ('individual','business')),
  pref text not null check (char_length(pref) <= 100),
  city text check (char_length(city) <= 100),
  purpose text not null check (char_length(purpose) <= 100),
  source text not null check (source in ('chat','finder'))
);
alter table public.leads enable row level security;
alter table public.research_requests enable row level security;
revoke all on public.leads, public.research_requests from anon, authenticated;
grant insert on public.leads, public.research_requests to anon;
create policy "insert only" on public.leads for insert to anon with check (true);
create policy "insert only" on public.research_requests for insert to anon with check (true);
