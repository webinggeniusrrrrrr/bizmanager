create or replace function private.manage_business_member(p_business_id uuid,p_member_id uuid,p_action text,p_role text default null)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_actor uuid:=auth.uid(); v_target_role text; v_owner_count integer;
begin
 if v_actor is null then raise exception 'Sign in required.'; end if;
 if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=v_actor and role='owner') then raise exception 'Only a business owner can manage staff.'; end if;
 perform 1 from public.businesses where id=p_business_id for update;
 if not found then raise exception 'Business not found.'; end if;
 select role into v_target_role from public.business_members where id=p_member_id and business_id=p_business_id for update;
 if not found then raise exception 'Team member not found.'; end if;
 if p_action not in ('change_role','remove') then raise exception 'Invalid staff action.'; end if;
 if p_action='change_role' and (p_role is null or p_role not in ('owner','manager','cashier','staff')) then raise exception 'Choose a valid staff role.'; end if;
 if v_target_role='owner' and (p_action='remove' or (p_action='change_role' and p_role<>'owner')) then
  select count(*) into v_owner_count from public.business_members where business_id=p_business_id and role='owner';
  if v_owner_count<=1 then raise exception 'The last business owner cannot be removed or demoted.'; end if;
 end if;
 if p_action='remove' then delete from public.business_members where id=p_member_id and business_id=p_business_id;
 else update public.business_members set role=p_role where id=p_member_id and business_id=p_business_id; end if;
end; $$;
revoke all on function private.manage_business_member(uuid,uuid,text,text) from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.manage_business_member(uuid,uuid,text,text) to authenticated;
create or replace function public.manage_business_member(p_business_id uuid,p_member_id uuid,p_action text,p_role text default null)
returns void language sql security invoker set search_path=pg_catalog,public as $$
 select private.manage_business_member(p_business_id,p_member_id,p_action,p_role);
$$;
revoke all on function public.manage_business_member(uuid,uuid,text,text) from public,anon;
grant execute on function public.manage_business_member(uuid,uuid,text,text) to authenticated;