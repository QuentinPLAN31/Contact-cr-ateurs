-- À coller dans Supabase > SQL Editor > Run (ne supprime aucune donnée)
alter table creators add column if not exists job_id bigint;
alter table creators add column if not exists theme text;
alter table scrape_jobs add column if not exists label text;
