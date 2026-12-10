
create or replace function public.guard_claim()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_high boolean;
begin
  select (high_value or category in ('id_card','valuable')) into v_high
  from public.items where id = new.found_item_id;
  new.needs_admin_approval := coalesce(v_high, false);
  new.updated_at := now();
  if new.approved_by is not null and not exists (
    select 1 from public.user_roles where user_id = new.approved_by and role in ('mediator','admin')) then
    raise exception 'Only a mediator or admin can approve a claim';
  end if;
  if new.admin_approved_by is not null and not exists (
    select 1 from public.user_roles where user_id = new.admin_approved_by and role = 'admin') then
    raise exception 'Only an admin can give admin approval';
  end if;
  if new.status in ('approved','ready_for_pickup','collected') then
    if not exists (select 1 from public.claim_answers where claim_id = new.id)
       or exists (select 1 from public.claim_answers
                  where claim_id = new.id and (answer is null or btrim(answer) = '')) then
      raise exception 'Every ownership question must be answered before an item is released';
    end if;
    if new.approved_by is null then
      raise exception 'A mediator must approve the claim before an item is released';
    end if;
    if new.needs_admin_approval and new.admin_approved_by is null then
      raise exception 'Valuables and ID cards need admin approval';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.guard_claim() from public, anon, authenticated;

alter table public.custody_events alter column created_at set default clock_timestamp();

create index claims_approved_by_idx on public.claims (approved_by);
create index claims_admin_approved_by_idx on public.claims (admin_approved_by);
create index custody_events_from_desk_idx on public.custody_events (from_desk_id);
create index custody_events_to_desk_idx on public.custody_events (to_desk_id);
create index disputes_resolved_by_idx on public.disputes (resolved_by);
