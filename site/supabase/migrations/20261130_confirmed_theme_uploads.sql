begin;

create function public.current_user_email_confirmed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
  );
$$;

revoke all on function public.current_user_email_confirmed() from public, anon, authenticated;
grant execute on function public.current_user_email_confirmed() to authenticated;

drop policy theme_submissions_insert_owner on storage.objects;

create policy theme_submissions_insert_owner
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'theme-submissions'
    and public.current_user_email_confirmed()
    and (storage.foldername(name))[1] = auth.uid()::text
    and name ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]moontheme$')
    and (
      select count(*)
      from storage.objects existing
      where existing.bucket_id = 'theme-submissions'
        and (storage.foldername(existing.name))[1] = auth.uid()::text
    ) < 5
  );

commit;
