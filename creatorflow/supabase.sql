-- À coller dans Supabase > SQL Editor > Run
-- Repart de zéro avec des comptes utilisateurs (les anciennes données de test sont supprimées).
drop table if exists messages, scrape_jobs, creators, sequence, settings cascade;

create table creators (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  name text not null,
  platform text default 'youtube',
  url text,
  website text,
  email text,
  niche text,
  audience bigint default 0,
  status text default 'new',
  notes text,
  step int default 0,
  last_sent_at timestamptz,
  job_id bigint,
  theme text,
  created_at timestamptz default now()
);
create index creators_user_idx on creators (user_id, id desc);

create table sequence (
  user_id uuid not null,
  step int not null,
  delay_days int default 0,
  subject text,
  body text,
  primary key (user_id, step)
);

create table settings (
  user_id uuid not null,
  key text not null,
  value text,
  primary key (user_id, key)
);

create table messages (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  creator_id bigint,
  step int,
  channel text default 'email',
  subject text,
  body text,
  ok boolean default true,
  error text,
  sent_at timestamptz default now()
);
create index messages_user_idx on messages (user_id, sent_at desc);

create table scrape_jobs (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  platform text not null,
  query text not null,
  min_followers int default 0,
  max_followers int default 0,
  max_results int default 50,
  status text default 'pending',
  found int default 0,
  added int default 0,
  message text,
  label text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index scrape_jobs_user_idx on scrape_jobs (user_id, id desc);

alter table creators enable row level security;
alter table sequence enable row level security;
alter table settings enable row level security;
alter table messages enable row level security;
alter table scrape_jobs enable row level security;
