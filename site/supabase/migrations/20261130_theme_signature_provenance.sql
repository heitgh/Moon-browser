begin;

alter table public.theme_versions
  add column package_trust text not null default 'local'
    check (package_trust in ('official', 'local')),
  add column signature_key_id text not null default repeat('0', 64)
    check (signature_key_id ~ '^[a-f0-9]{64}$');

drop function public.register_theme_submission(
  uuid, text, text, text, text, text, smallint, jsonb, jsonb, text, text, integer, jsonb
);

create function public.register_theme_submission(
  p_owner_id uuid,
  p_package_id text,
  p_slug text,
  p_title text,
  p_description text,
  p_version text,
  p_schema_version smallint,
  p_manifest jsonb,
  p_tokens jsonb,
  p_package_trust text,
  p_signature_key_id text,
  p_archive_path text,
  p_archive_sha256 text,
  p_archive_bytes integer,
  p_assets jsonb
)
returns table (created_theme_id uuid, created_version_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_theme_id uuid;
  v_version_id uuid;
  v_theme_status text;
  v_published_version_id uuid;
  v_asset jsonb;
begin
  if p_assets is null or jsonb_typeof(p_assets) <> 'array' then
    raise exception 'invalid_assets';
  end if;

  if jsonb_array_length(p_assets) > 32 then
    raise exception 'too_many_assets';
  end if;

  select t.id, t.status, t.published_version_id
    into v_theme_id, v_theme_status, v_published_version_id
  from public.themes t
  where t.owner_id = p_owner_id
    and t.package_id = p_package_id
  for update;

  if v_theme_id is null then
    insert into public.themes (
      owner_id, package_id, slug, title, description, status, submitted_at
    ) values (
      p_owner_id, p_package_id, p_slug, p_title, p_description, 'pending', now()
    )
    returning id into v_theme_id;
  elsif v_theme_status = 'removed' then
    raise exception 'theme_removed';
  elsif v_published_version_id is null and v_theme_status in ('draft', 'rejected') then
    update public.themes
    set slug = p_slug,
        title = p_title,
        description = p_description,
        status = 'pending',
        submitted_at = now(),
        updated_at = now()
    where id = v_theme_id;
  end if;

  insert into public.theme_versions (
    theme_id, version, schema_version, manifest, tokens, package_trust,
    signature_key_id, archive_path, archive_sha256, archive_bytes, status, submitted_at
  ) values (
    v_theme_id, p_version, p_schema_version, p_manifest, p_tokens, p_package_trust,
    p_signature_key_id, p_archive_path, p_archive_sha256, p_archive_bytes, 'pending', now()
  )
  returning id into v_version_id;

  for v_asset in select value from jsonb_array_elements(p_assets)
  loop
    insert into public.theme_assets (version_id, path, sha256, bytes, mime)
    values (
      v_version_id,
      v_asset ->> 'path',
      v_asset ->> 'sha256',
      (v_asset ->> 'bytes')::integer,
      v_asset ->> 'mime'
    );
  end loop;

  return query select v_theme_id, v_version_id;
end;
$$;

revoke all on function public.register_theme_submission(
  uuid, text, text, text, text, text, smallint, jsonb, jsonb, text, text, text, text, integer, jsonb
) from public, anon, authenticated;
grant execute on function public.register_theme_submission(
  uuid, text, text, text, text, text, smallint, jsonb, jsonb, text, text, text, text, integer, jsonb
) to service_role;

commit;
