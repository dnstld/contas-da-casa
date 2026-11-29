begin;

-- PostgreSQL requires recreating the function to add a result column.
drop function public.list_web_wallet_members(uuid);

create function public.list_web_wallet_members(p_wallet_id uuid)
returns table (user_id uuid, display_name text, email text, avatar_url text)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, p.display_name, u.email::text, p.avatar_url
  from public.wallet_members m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.wallet_id = p_wallet_id and exists (
    select 1 from public.wallet_members caller
    where caller.wallet_id = p_wallet_id and caller.user_id = (select auth.uid())
  )
  order by m.joined_at, m.user_id;
$$;

revoke execute on function public.list_web_wallet_members(uuid) from public, anon, service_role;
grant execute on function public.list_web_wallet_members(uuid) to authenticated;

commit;
