create or replace function private.create_business_invitation(p_business_id uuid,p_email text,p_role text)
returns text language plpgsql security definer set search_path=pg_catalog,public,private,extensions as $$
declare v_actor uuid:=auth.uid(); v_token text; v_email text:=lower(trim(p_email));
begin
 if v_actor is null then raise exception 'Sign in required.'; end if;
 if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=v_actor and role='owner') then raise exception 'Only the business owner can invite staff.'; end if;
 if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Enter a valid email address.'; end if;
 if p_role not in ('manager','cashier','staff') then raise exception 'Invalid invitation role.'; end if;
 if exists(select 1 from public.business_members bm join auth.users u on u.id=bm.user_id where bm.business_id=p_business_id and lower(u.email)=v_email) then raise exception 'That person is already a member of this business.'; end if;
 delete from private.business_invitations where business_id=p_business_id and lower(email)=v_email and accepted_at is null;
 v_token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into private.business_invitations(business_id,email,role,token_hash,created_by) values(p_business_id,v_email,p_role,encode(sha256(convert_to(v_token,'UTF8')),'hex'),v_actor);
 return v_token;
end; $$;
create or replace function private.accept_business_invitation(p_token text)
returns void language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare v_actor uuid:=auth.uid(); v_email text; v_confirmed timestamptz; v_inv private.business_invitations%rowtype;
begin
 if v_actor is null then raise exception 'Sign in first, using the invited email address.'; end if;
 select lower(email),email_confirmed_at into v_email,v_confirmed from auth.users where id=v_actor;
 if v_email is null or v_confirmed is null then raise exception 'Verify your account email before accepting this invitation.'; end if;
 select * into v_inv from private.business_invitations where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and accepted_at is null and expires_at>now() for update;
 if not found then raise exception 'This invitation is invalid, expired, or already used.'; end if;
 if lower(v_inv.email)<>v_email then raise exception 'Sign in with the verified email address this invitation was created for.'; end if;
 insert into public.business_members(business_id,user_id,role) values(v_inv.business_id,v_actor,v_inv.role)
 on conflict(business_id,user_id) do update set role=excluded.role;
 update private.business_invitations set accepted_at=now() where id=v_inv.id;
end; $$;