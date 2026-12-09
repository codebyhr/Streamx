-- Run this file once in the Supabase SQL Editor for your project.

create table if not exists public.shorts_recovery_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  locked_until timestamptz,
  reservation_id uuid,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.shorts_recovery_codes enable row level security;
revoke all on public.shorts_recovery_codes from anon, authenticated;
grant select, insert, update, delete on public.shorts_recovery_codes to service_role;

create or replace function public.reserve_shorts_recovery_code(
  p_email text,
  p_code_hash text,
  p_reservation_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  recovery public.shorts_recovery_codes%rowtype;
begin
  select *
    into recovery
    from public.shorts_recovery_codes
    where email = lower(trim(p_email))
    for update;

  if not found then
    return null;
  end if;

  if recovery.expires_at <= now() then
    delete from public.shorts_recovery_codes where user_id = recovery.user_id;
    return null;
  end if;

  if recovery.reservation_id is not null then
    if recovery.locked_until > now() then
      return null;
    end if;
    delete from public.shorts_recovery_codes where user_id = recovery.user_id;
    return null;
  end if;

  if recovery.locked_until > now() then
    return null;
  end if;

  if recovery.failed_attempts >= 5 then
    update public.shorts_recovery_codes
      set failed_attempts = 0, locked_until = null
      where user_id = recovery.user_id;
    recovery.failed_attempts := 0;
  end if;

  if recovery.code_hash <> lower(p_code_hash) then
    update public.shorts_recovery_codes
      set failed_attempts = failed_attempts + 1,
          locked_until = case
            when failed_attempts + 1 >= 5 then now() + interval '15 minutes'
            else null
          end
      where user_id = recovery.user_id;
    return null;
  end if;

  update public.shorts_recovery_codes
    set reservation_id = p_reservation_id,
        locked_until = now() + interval '5 minutes'
    where user_id = recovery.user_id;

  return recovery.user_id;
end;
$$;

create or replace function public.complete_shorts_recovery_code(
  p_user_id uuid,
  p_reservation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shorts_recovery_codes
    where user_id = p_user_id
      and reservation_id = p_reservation_id;
  return found;
end;
$$;

create or replace function public.release_shorts_recovery_code(
  p_user_id uuid,
  p_reservation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shorts_recovery_codes
    set reservation_id = null, locked_until = null
    where user_id = p_user_id
      and reservation_id = p_reservation_id;
  return found;
end;
$$;

revoke all on function public.reserve_shorts_recovery_code(text, text, uuid)
  from public, anon, authenticated;
revoke all on function public.complete_shorts_recovery_code(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.release_shorts_recovery_code(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.reserve_shorts_recovery_code(text, text, uuid)
  to service_role;
grant execute on function public.complete_shorts_recovery_code(uuid, uuid)
  to service_role;
grant execute on function public.release_shorts_recovery_code(uuid, uuid)
  to service_role;

create table if not exists public.video_series (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '',
  poster_url text check (
    poster_url is null or
    poster_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.](jpg|png|webp)([?].*)?$'
  ),
  backdrop_url text check (
    backdrop_url is null or
    backdrop_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.](jpg|png|webp)([?].*)?$'
  ),
  user_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null
    check (char_length(btrim(author_name)) between 1 and 40),
  created_at timestamptz not null default now(),
  constraint video_series_description_length_check
    check (char_length(btrim(description)) <= 1000)
);

alter table public.video_series enable row level security;
drop policy if exists "Authenticated users can read video series"
  on public.video_series;
create policy "Authenticated users can read video series"
  on public.video_series for select to authenticated
  using (true);

drop policy if exists "Streamx uploader can add own series"
  on public.video_series;
create policy "Streamx uploader can add own series"
  on public.video_series for insert to authenticated
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'hendrikbrouns2@hotmail.com'
    and user_id = auth.uid()
  );

drop policy if exists "Streamx uploader can update own series"
  on public.video_series;
create policy "Streamx uploader can update own series"
  on public.video_series for update to authenticated
  using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'hendrikbrouns2@hotmail.com'
    and user_id = auth.uid()
  )
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'hendrikbrouns2@hotmail.com'
    and user_id = auth.uid()
  );

drop policy if exists "Streamx uploader can remove own series"
  on public.video_series;
create policy "Streamx uploader can remove own series"
  on public.video_series for delete to authenticated
  using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'hendrikbrouns2@hotmail.com'
    and user_id = auth.uid()
  );

revoke all on public.video_series from public, anon, authenticated;
grant select, insert, delete on public.video_series to authenticated;
grant update (backdrop_url) on public.video_series to authenticated;
grant all on public.video_series to service_role;

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 128),
  description text not null default '',
  age_rating text not null default 'AL',
  video_url text not null check (
    video_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.]mp4([?].*)?$'
  ),
  poster_url text check (
    poster_url is null or
    poster_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.](jpg|png|webp)([?].*)?$'
  ),
  backdrop_url text check (
    backdrop_url is null or
    backdrop_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.](jpg|png|webp)([?].*)?$'
  ),
  type text not null check (type = 'video'),
  media_type text not null default 'film'
    check (media_type in ('film', 'episode')),
  series_id uuid references public.video_series (id) on delete cascade,
  season_number integer,
  episode_number integer,
  user_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null
    check (char_length(btrim(author_name)) between 1 and 40),
  created_at timestamptz not null default now(),
  constraint videos_episode_metadata_check check (
    (media_type = 'film' and series_id is null and season_number is null and episode_number is null)
    or
    (
      media_type = 'episode' and series_id is not null
      and season_number is not null and season_number > 0
      and episode_number is not null and episode_number > 0
    )
  )
);

alter table public.videos
  add column if not exists poster_url text;

alter table public.videos
  add column if not exists backdrop_url text check (
    backdrop_url is null or
    backdrop_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.](jpg|png|webp)([?].*)?$'
  );

alter table public.video_series
  add column if not exists backdrop_url text check (
    backdrop_url is null or
    backdrop_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.](jpg|png|webp)([?].*)?$'
  );

alter table public.videos
  add column if not exists media_type text not null default 'film';

alter table public.videos
  add column if not exists series_id uuid
    references public.video_series (id) on delete cascade;

alter table public.videos
  add column if not exists season_number integer;

alter table public.videos
  add column if not exists episode_number integer;

alter table public.videos
  drop constraint if exists videos_media_type_check;

alter table public.videos
  add constraint videos_media_type_check
  check (media_type in ('film', 'episode'));

alter table public.videos
  drop constraint if exists videos_episode_metadata_check;

alter table public.videos
  add constraint videos_episode_metadata_check check (
    (
      media_type = 'film' and series_id is null
      and season_number is null and episode_number is null
    )
    or
    (
      media_type = 'episode' and series_id is not null
      and season_number is not null and season_number > 0
      and episode_number is not null and episode_number > 0
    )
  );

alter table public.videos
  add column if not exists description text not null default '';

alter table public.videos
  drop constraint if exists videos_description_length_check;

alter table public.videos
  add constraint videos_description_length_check
  check (char_length(btrim(description)) <= 1000);

alter table public.videos
  add column if not exists age_rating text not null default 'AL';

alter table public.videos
  drop constraint if exists videos_age_rating_check;

alter table public.videos
  add constraint videos_age_rating_check
  check (age_rating in ('AL', '6', '9', '12', '16', '18'));

alter table public.videos
  drop constraint if exists videos_video_url_check;

alter table public.videos
  add constraint videos_video_url_check check (
    video_url ~* '^https://github[.]com/[^/]+/[^/]+/releases/download/[^/]+/[^/?]+[.]mp4([?].*)?$'
  );

create index if not exists videos_type_created_idx
  on public.videos (type, created_at desc);

create index if not exists videos_series_episode_idx
  on public.videos (series_id, season_number, episode_number);

create unique index if not exists videos_series_episode_unique_idx
  on public.videos (series_id, season_number, episode_number)
  where media_type = 'episode';

alter table public.videos enable row level security;

drop policy if exists "Anyone can read videos" on public.videos;
drop policy if exists "Authenticated users can read videos" on public.videos;
create policy "Authenticated users can read videos"
  on public.videos for select to authenticated
  using (true);

drop policy if exists "Users can add their own videos" on public.videos;
drop policy if exists "Users can remove their own videos" on public.videos;
drop policy if exists "Streamx uploader can add own videos" on public.videos;
create policy "Streamx uploader can add own videos"
  on public.videos for insert to authenticated
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'hendrikbrouns2@hotmail.com'
    and user_id = auth.uid()
  );

revoke all on public.videos from anon, authenticated;
grant select, insert on public.videos to authenticated;

create or replace view public.video_catalog as
select
  public.videos.id,
  public.videos.title,
  public.videos.description,
  public.videos.age_rating,
  public.videos.poster_url,
  public.videos.type,
  public.videos.author_name,
  public.videos.created_at,
  public.videos.media_type,
  public.videos.series_id,
  public.videos.season_number,
  public.videos.episode_number,
  video_series.title as series_title,
  video_series.description as series_description,
  video_series.poster_url as series_poster_url,
  public.videos.video_url,
  public.videos.backdrop_url,
  video_series.backdrop_url as series_backdrop_url
from public.videos
left join public.video_series on video_series.id = public.videos.series_id
where public.videos.type = 'video';

comment on view public.video_catalog is
  'Public catalog metadata and public GitHub URLs; media bytes stay on GitHub.';

revoke all on public.video_catalog from public, anon, authenticated;
grant select on public.video_catalog to anon, authenticated;

create table if not exists public.video_watch_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  position_seconds double precision not null check (position_seconds > 0),
  duration_seconds double precision not null
    check (duration_seconds > position_seconds),
  updated_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

create index if not exists video_watch_progress_user_updated_idx
  on public.video_watch_progress (user_id, updated_at desc);

alter table public.video_watch_progress enable row level security;
drop policy if exists "Users manage their own video watch progress"
  on public.video_watch_progress;
create policy "Users manage their own video watch progress"
  on public.video_watch_progress for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.video_watch_progress from anon, authenticated;
grant select, insert, update, delete
  on public.video_watch_progress to authenticated;

create or replace function public.set_video_watch_progress_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists set_video_watch_progress_updated_at
  on public.video_watch_progress;
create trigger set_video_watch_progress_updated_at
  before update on public.video_watch_progress
  for each row execute function public.set_video_watch_progress_updated_at();

create table if not exists public.video_watchlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

create index if not exists video_watchlist_video_idx
  on public.video_watchlist (video_id);

alter table public.video_watchlist enable row level security;
drop policy if exists "Users manage their own video watchlist"
  on public.video_watchlist;
create policy "Users manage their own video watchlist"
  on public.video_watchlist for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.video_watchlist from anon, authenticated;
grant select, insert, update, delete
  on public.video_watchlist to authenticated;

create table if not exists public.video_upload_sessions (
  id uuid primary key default gen_random_uuid(),
  release_id bigint not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 128),
  description text not null default '',
  age_rating text not null default 'AL',
  tag text not null check (tag ~ '^[a-z0-9-]{1,70}$'),
  media_type text not null default 'film'
    check (media_type in ('film', 'episode')),
  series_id uuid references public.video_series (id) on delete cascade,
  series_title text,
  series_description text not null default '',
  season_number integer,
  episode_number integer,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint video_upload_sessions_episode_metadata_check check (
    (media_type = 'film' and series_id is null and series_title is null and season_number is null and episode_number is null)
    or
    (
      media_type = 'episode'
      and season_number is not null and season_number > 0
      and episode_number is not null and episode_number > 0
      and (
        (series_id is not null and series_title is null)
        or (
          series_id is null
          and series_title is not null
          and char_length(btrim(series_title)) between 1 and 120
        )
      )
    )
  )
);

alter table public.video_upload_sessions
  add column if not exists description text not null default '';

alter table public.video_upload_sessions
  drop constraint if exists video_upload_sessions_description_length_check;

alter table public.video_upload_sessions
  add constraint video_upload_sessions_description_length_check
  check (char_length(btrim(description)) <= 1000);

alter table public.video_upload_sessions
  add column if not exists age_rating text not null default 'AL';

alter table public.video_upload_sessions
  add column if not exists media_type text not null default 'film';

alter table public.video_upload_sessions
  add column if not exists series_id uuid
    references public.video_series (id) on delete cascade;

alter table public.video_upload_sessions
  add column if not exists series_title text;

alter table public.video_upload_sessions
  add column if not exists series_description text not null default '';

alter table public.video_upload_sessions
  add column if not exists season_number integer;

alter table public.video_upload_sessions
  add column if not exists episode_number integer;

alter table public.video_upload_sessions
  drop constraint if exists video_upload_sessions_age_rating_check;

alter table public.video_upload_sessions
  add constraint video_upload_sessions_age_rating_check
  check (age_rating in ('AL', '6', '9', '12', '16', '18'));

alter table public.video_upload_sessions
  drop constraint if exists video_upload_sessions_media_type_check;

alter table public.video_upload_sessions
  add constraint video_upload_sessions_media_type_check
  check (media_type in ('film', 'episode'));

alter table public.video_upload_sessions
  drop constraint if exists video_upload_sessions_episode_metadata_check;

alter table public.video_upload_sessions
  add constraint video_upload_sessions_episode_metadata_check check (
    (
      media_type = 'film' and series_id is null and series_title is null
      and season_number is null and episode_number is null
    )
    or
    (
      media_type = 'episode'
      and season_number is not null and season_number > 0
      and episode_number is not null and episode_number > 0
      and (
        (series_id is not null and series_title is null)
        or (
          series_id is null
          and series_title is not null
          and char_length(btrim(series_title)) between 1 and 120
        )
      )
    )
  );

alter table public.video_upload_sessions enable row level security;

drop policy if exists "Users can read their own video upload sessions"
  on public.video_upload_sessions;
create policy "Users can read their own video upload sessions"
  on public.video_upload_sessions for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.video_upload_sessions from anon, authenticated;
grant select on public.video_upload_sessions to authenticated;
grant all on public.video_upload_sessions to service_role;
