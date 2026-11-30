begin;

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (
    username = lower(username)
    and username ~ '^[a-z0-9][a-z0-9_-]{2,23}$'
  ),
  display_name text not null default '' check (char_length(display_name) <= 80),
  bio text not null default '' check (char_length(bio) <= 280),
  links jsonb not null default '[]'::jsonb check (
    jsonb_typeof(links) = 'array'
    and jsonb_array_length(links) <= 5
  ),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_username_lower_unique on public.profiles (lower(username));

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  locale text not null default 'pt-BR' check (locale in ('pt-BR', 'en', 'es')),
  appearance text not null default 'system' check (appearance in ('system', 'dark', 'light', 'contrast')),
  text_scale_percent smallint not null default 100 check (text_scale_percent between 80 and 200),
  reduce_motion boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('moderator', 'administrator')),
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users (id) on delete set null,
  primary key (user_id, role)
);

create table public.themes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete restrict,
  package_id text not null check (package_id ~ '^[a-z0-9][a-z0-9.-]{2,63}$'),
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9.-]{2,63}$'),
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '' check (char_length(description) <= 500),
  status text not null default 'pending' check (status in ('draft', 'pending', 'published', 'rejected', 'removed')),
  published_version_id uuid,
  submitted_at timestamptz not null default now(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, package_id)
);

create table public.theme_versions (
  id uuid primary key default gen_random_uuid(),
  theme_id uuid not null references public.themes (id) on delete cascade,
  version text not null check (version ~ '^\\d+\\.\\d+\\.\\d+(-[0-9A-Za-z.-]+)?$'),
  schema_version smallint not null check (schema_version in (1, 2)),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  tokens jsonb not null check (jsonb_typeof(tokens) = 'object'),
  archive_path text not null unique,
  archive_sha256 text not null check (archive_sha256 ~ '^[a-f0-9]{64}$'),
  archive_bytes integer not null check (archive_bytes between 1 and 8388608),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  review_reason text,
  reviewer_id uuid references auth.users (id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (theme_id, version),
  unique (id, theme_id)
);

alter table public.themes
  add constraint themes_published_version_belongs_to_theme
  foreign key (published_version_id, id)
  references public.theme_versions (id, theme_id)
  on delete restrict;

create table public.theme_assets (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.theme_versions (id) on delete cascade,
  path text not null check (char_length(path) between 1 and 240),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  bytes integer not null check (bytes between 0 and 4194304),
  mime text not null check (mime in ('application/json', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml')),
  created_at timestamptz not null default now(),
  unique (version_id, path)
);

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.user_roles enable row level security;
alter table public.themes enable row level security;
alter table public.theme_versions enable row level security;
alter table public.theme_assets enable row level security;

revoke all on public.profiles, public.user_preferences, public.user_roles, public.themes, public.theme_versions, public.theme_assets from anon, authenticated;
grant select (user_id, username, display_name, bio, links, is_public, created_at, updated_at) on public.profiles to anon, authenticated;
grant select, update (locale, appearance, text_scale_percent, reduce_motion, updated_at) on public.user_preferences to authenticated;
grant select (id, owner_id, package_id, slug, title, description, status, published_version_id, submitted_at, published_at, created_at, updated_at) on public.themes to anon, authenticated;
grant select (id, theme_id, version, schema_version, manifest, tokens, status, submitted_at, reviewed_at, created_at) on public.theme_versions to anon, authenticated;
grant select (id, version_id, path, sha256, bytes, mime, created_at) on public.theme_assets to anon, authenticated;
grant all on public.profiles, public.user_preferences, public.user_roles, public.themes, public.theme_versions, public.theme_assets to service_role;

create policy profiles_public_read
  on public.profiles for select to anon, authenticated
  using (is_public);

create policy profiles_owner_read
  on public.profiles for select to authenticated
  using (auth.uid() = user_id);

create policy preferences_owner_read
  on public.user_preferences for select to authenticated
  using (auth.uid() = user_id);

create policy preferences_owner_update
  on public.user_preferences for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy themes_public_read
  on public.themes for select to anon, authenticated
  using (status = 'published');

create policy themes_owner_read
  on public.themes for select to authenticated
  using (auth.uid() = owner_id);

create policy theme_versions_public_read
  on public.theme_versions for select to anon, authenticated
  using (
    exists (
      select 1
      from public.themes t
      where t.id = theme_versions.theme_id
        and t.status = 'published'
        and t.published_version_id = theme_versions.id
    )
  );

create policy theme_versions_owner_read
  on public.theme_versions for select to authenticated
  using (
    exists (
      select 1
      from public.themes t
      where t.id = theme_versions.theme_id
        and t.owner_id = auth.uid()
    )
  );

create policy theme_assets_public_read
  on public.theme_assets for select to anon, authenticated
  using (
    exists (
      select 1
      from public.theme_versions v
      join public.themes t on t.id = v.theme_id
      where v.id = theme_assets.version_id
        and t.status = 'published'
        and t.published_version_id = v.id
    )
  );

create policy theme_assets_owner_read
  on public.theme_assets for select to authenticated
  using (
    exists (
      select 1
      from public.theme_versions v
      join public.themes t on t.id = v.theme_id
      where v.id = theme_assets.version_id
        and t.owner_id = auth.uid()
    )
  );

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, username)
  values (
    new.id,
    'moon_' || substring(replace(new.id::text, '-', ''), 1, 12)
  )
  on conflict (user_id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'theme-submissions',
  'theme-submissions',
  false,
  8388608,
  array['application/zip', 'application/octet-stream', 'application/x-zip-compressed', 'application/vnd.moon.theme']
);

create policy theme_submissions_insert_owner
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'theme-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
    and name ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]moontheme$')
    and (
      select count(*)
      from storage.objects existing
      where existing.bucket_id = 'theme-submissions'
        and (storage.foldername(existing.name))[1] = auth.uid()::text
    ) < 5
  );

create policy theme_submissions_read_owner
  on storage.objects for select to authenticated
  using (
    bucket_id = 'theme-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy theme_submissions_delete_owner
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'theme-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

commit;
