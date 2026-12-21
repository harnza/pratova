-- Pratova: initial schema
-- Paste into the Supabase SQL editor and run once.
-- Tables are private: RLS is on with no policies, and only service_role
-- (used by the Netlify function and the import script) can read or write.

begin;

-- Service codes shared with the intake form and landscaper form
-- lawn-care, sod-install, hardscaping, irrigation, tree-work, landscape-design, seasonal-cleanup

create table public.landscapers (
  id                   uuid primary key default gen_random_uuid(),
  business_name        text not null,
  contact_name         text,
  email                text,
  phone                text,
  base_zip             text check (base_zip ~ '^[0-9]{5}$'),
  service_radius_miles int  not null default 15 check (service_radius_miles > 0),
  services             text[] not null default '{}' check (
    services <@ array['lawn-care','sod-install','hardscaping','irrigation',
                      'tree-work','landscape-design','seasonal-cleanup']::text[]
  ),
  min_job_budget       text,
  notes                text,
  needs_review         boolean not null default false,
  active               boolean not null default true,
  created_at           timestamptz not null default now()
);

create table public.leads (
  id          uuid primary key default gen_random_uuid(),
  service     text check (service in ('lawn-care','sod-install','hardscaping','irrigation',
                                      'tree-work','landscape-design','seasonal-cleanup')),
  description text,
  yard_size   text,
  timeline    text,
  budget      text,
  zip         text,
  name        text,
  email       text,
  phone       text,
  status      text not null default 'new' check (status in ('new','matched','closed')),
  created_at  timestamptz not null default now()
);

create table public.matches (
  id            uuid primary key default gen_random_uuid(),
  lead_id       uuid not null references public.leads(id) on delete cascade,
  landscaper_id uuid not null references public.landscapers(id) on delete cascade,
  score         numeric,
  rank          int,
  created_at    timestamptz not null default now(),
  unique (lead_id, landscaper_id)
);

create index landscapers_services_idx on public.landscapers using gin (services);
create index landscapers_base_zip_idx on public.landscapers (base_zip);
create index leads_status_idx         on public.leads (status);
create index matches_lead_id_idx      on public.matches (lead_id);
create index matches_landscaper_idx   on public.matches (landscaper_id);

-- Row Level Security on, with no policies: anon/authenticated get nothing.
alter table public.landscapers enable row level security;
alter table public.leads       enable row level security;
alter table public.matches     enable row level security;

-- Supabase grants new public tables to anon and authenticated by default,
-- so take those away explicitly, then grant only service_role.
revoke all on public.landscapers, public.leads, public.matches from public, anon, authenticated;
grant select, insert, update, delete on public.landscapers, public.leads, public.matches to service_role;

commit;
