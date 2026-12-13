-- ============================================================
-- ECJ 2026 Wrapped — "A Little Time Capsule of Us"
-- Run in the Supabase SQL Editor BEFORE deploying the matching code.
-- Additive and safe to re-run: no existing table is changed.
--
-- Privacy by design:
--   * The submissions table has NO user_id / email / username column.
--   * Nobody writes to it directly. The site calls submit_ecj_wrapped()
--     from a server route that never forwards the member's login.
--   * The two anonymous answers are stored with the DATE only (not the time),
--     so they cannot be matched to the named memory sent in the same form.
--   * Only admins (public.is_admin()) can read, update or delete.
-- ============================================================

-- 1. Campaign settings: one row per campaign, the single source of truth
--    for "is the time capsule open?".
create table if not exists public.ecj_wrapped_campaigns (
  id text primary key,
  name text not null,
  campaign_year integer not null,
  is_open boolean not null default true,
  intro text,
  deadline timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.ecj_wrapped_campaigns (id, name, campaign_year, is_open, intro, deadline)
values (
  'ecj-2026',
  'English Club Jogja 2026 Wrapped',
  2026,
  true,
  'A year full of conversations, unexpected friendships, new experiences, and little moments worth remembering.',
  null
)
on conflict (id) do nothing;

alter table public.ecj_wrapped_campaigns enable row level security;

drop policy if exists "Anyone can read wrapped campaigns" on public.ecj_wrapped_campaigns;
create policy "Anyone can read wrapped campaigns"
  on public.ecj_wrapped_campaigns for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can update wrapped campaigns" on public.ecj_wrapped_campaigns;
create policy "Admins can update wrapped campaigns"
  on public.ecj_wrapped_campaigns for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.ecj_wrapped_campaigns from anon, authenticated;
grant select on public.ecj_wrapped_campaigns to anon, authenticated;
grant update (is_open, intro, deadline, updated_at) on public.ecj_wrapped_campaigns to authenticated;

-- 2. Submissions. image_path is the file's path inside the private
--    wrapped-memories bucket (admins open it through a short-lived signed URL).
create table if not exists public.ecj_2026_wrapped_submissions (
  id uuid primary key default gen_random_uuid(),
  submission_type text not null
    check (submission_type in ('future_self_wish', 'ecj_wish', 'ecj_memory')),
  content text not null
    check (char_length(content) between 1 and 2000),
  contributor_name text
    check (contributor_name is null or char_length(contributor_name) between 1 and 80),
  image_path text unique,
  social_media_consent boolean,
  publication_status text
    check (publication_status is null or publication_status in ('new', 'selected', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Name, photo, consent and status belong to memories only.
  constraint wrapped_memory_fields check (
    case when submission_type = 'ecj_memory'
      then contributor_name is not null
       and social_media_consent is not null
       and publication_status is not null
      else contributor_name is null
       and image_path is null
       and social_media_consent is null
       and publication_status is null
    end
  ),
  -- A memory can only go to social media if its author agreed.
  constraint wrapped_consent_before_publishing check (
    publication_status is null
    or publication_status = 'new'
    or social_media_consent = true
  )
);

create index if not exists ecj_2026_wrapped_type_created_idx
  on public.ecj_2026_wrapped_submissions (submission_type, created_at desc);

alter table public.ecj_2026_wrapped_submissions enable row level security;

-- No insert policy on purpose: submissions only arrive through submit_ecj_wrapped().
drop policy if exists "Admins can read wrapped submissions" on public.ecj_2026_wrapped_submissions;
create policy "Admins can read wrapped submissions"
  on public.ecj_2026_wrapped_submissions for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can update wrapped submissions" on public.ecj_2026_wrapped_submissions;
create policy "Admins can update wrapped submissions"
  on public.ecj_2026_wrapped_submissions for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete wrapped submissions" on public.ecj_2026_wrapped_submissions;
create policy "Admins can delete wrapped submissions"
  on public.ecj_2026_wrapped_submissions for delete
  to authenticated
  using (public.is_admin());

revoke all on public.ecj_2026_wrapped_submissions from anon, authenticated;
grant select, delete on public.ecj_2026_wrapped_submissions to authenticated;
-- Admins may only change the social-media status, never the answers themselves.
grant update (publication_status) on public.ecj_2026_wrapped_submissions to authenticated;

create or replace function public.touch_wrapped_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists ecj_2026_wrapped_touch on public.ecj_2026_wrapped_submissions;
create trigger ecj_2026_wrapped_touch
  before update on public.ecj_2026_wrapped_submissions
  for each row execute function public.touch_wrapped_updated_at();

drop trigger if exists ecj_wrapped_campaigns_touch on public.ecj_wrapped_campaigns;
create trigger ecj_wrapped_campaigns_touch
  before update on public.ecj_wrapped_campaigns
  for each row execute function public.touch_wrapped_updated_at();

-- 3. Private bucket for memory photos (images only, max 5 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wrapped-memories', 'wrapped-memories', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The submit route uploads as an anonymous visitor; only admins can open or delete.
drop policy if exists "Anyone can upload a wrapped memory photo" on storage.objects;
create policy "Anyone can upload a wrapped memory photo"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'wrapped-memories' and name like 'memories/%');

drop policy if exists "Admins can view wrapped memory photos" on storage.objects;
create policy "Admins can view wrapped memory photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'wrapped-memories' and public.is_admin());

drop policy if exists "Admins can delete wrapped memory photos" on storage.objects;
create policy "Admins can delete wrapped memory photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'wrapped-memories' and public.is_admin());

-- 4. The only way in. Validates everything again on the database side.
create or replace function public.submit_ecj_wrapped(
  p_future_self text,
  p_ecj_wish text,
  p_memory text,
  p_contributor_name text,
  p_image_path text default null,
  p_social_media_consent boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign ecj_wrapped_campaigns%rowtype;
  v_future text;
  v_wish text;
  v_memory text;
  v_name text;
  v_path text;
  v_today timestamptz;
begin
  select * into v_campaign from ecj_wrapped_campaigns where id = 'ecj-2026';
  if not found or not v_campaign.is_open
     or (v_campaign.deadline is not null and now() >= v_campaign.deadline) then
    raise exception 'CAMPAIGN_CLOSED';
  end if;

  -- Strip control characters (keep line breaks and tabs), then trim.
  v_future := btrim(regexp_replace(coalesce(p_future_self, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  v_wish   := btrim(regexp_replace(coalesce(p_ecj_wish, ''),    '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  v_memory := btrim(regexp_replace(coalesce(p_memory, ''),      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  v_name   := btrim(regexp_replace(coalesce(p_contributor_name, ''), '[\x01-\x1F\x7F]', '', 'g'));
  v_path   := nullif(btrim(coalesce(p_image_path, '')), '');

  if char_length(v_future) not between 1 and 2000
     or char_length(v_wish) not between 1 and 2000
     or char_length(v_memory) not between 1 and 2000 then
    raise exception 'INVALID_CONTENT';
  end if;

  if char_length(v_name) not between 1 and 80 then
    raise exception 'INVALID_NAME';
  end if;

  if v_path is not null then
    if v_path !~ '^memories/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
       or not exists (select 1 from storage.objects where bucket_id = 'wrapped-memories' and name = v_path)
       or exists (select 1 from ecj_2026_wrapped_submissions where image_path = v_path) then
      raise exception 'INVALID_IMAGE';
    end if;
  end if;

  -- Anonymous answers keep the day only, so they can't be lined up with the memory.
  v_today := date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';

  insert into ecj_2026_wrapped_submissions (submission_type, content, created_at, updated_at)
  values ('future_self_wish', v_future, v_today, v_today),
         ('ecj_wish', v_wish, v_today, v_today);

  insert into ecj_2026_wrapped_submissions
    (submission_type, content, contributor_name, image_path, social_media_consent, publication_status)
  values
    ('ecj_memory', v_memory, v_name, v_path, coalesce(p_social_media_consent, false), 'new');
end;
$$;

revoke all on function public.submit_ecj_wrapped(text, text, text, text, text, boolean) from public;
grant execute on function public.submit_ecj_wrapped(text, text, text, text, text, boolean) to anon, authenticated;
