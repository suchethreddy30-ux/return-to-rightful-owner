alter table public.items add column last_actor_id uuid;
alter table public.claims
  add column check_verdict text check (check_verdict in ('fits','partly','does_not_fit')),
  add column check_summary text;

create unique index claims_one_open_per_item on public.claims (found_item_id)
  where status not in ('rejected','collected');
create index matches_lost_idx on public.matches (lost_item_id);

create or replace function public.log_custody_event()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_actor uuid := coalesce(auth.uid(), new.last_actor_id);
begin
  if tg_op = 'INSERT' then
    insert into public.custody_events (item_id, action, to_status, to_desk_id, actor_id, is_demo)
    values (new.id, 'reported', new.status, new.desk_id, v_actor, new.is_demo);
  elsif new.status is distinct from old.status or new.desk_id is distinct from old.desk_id then
    insert into public.custody_events (item_id, action, from_status, to_status, from_desk_id, to_desk_id, actor_id, is_demo)
    values (new.id,
      case when new.status is distinct from old.status then new.status::text else 'moved' end,
      old.status, new.status, old.desk_id, new.desk_id, v_actor, new.is_demo);
  end if;
  return new;
end $$;
revoke execute on function public.log_custody_event() from public, anon, authenticated;

-- item photos: each person adds only to their own folder; reading goes through the server
create policy "Reporter adds own item photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- demo data: one more handed-in item with a possible match and no claim yet
do $do$
declare src text; patched text;
begin
  select pg_get_functiondef('public.reset_demo_data()'::regprocedure) into src;
  patched := replace(src, 'l5 uuid; f6 uuid;', 'l5 uuid; f5 uuid; f6 uuid;');
  patched := replace(patched, '  -- 6. wristwatch', $blk$  -- 5b. earbuds handed in: possible match, no claim yet
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0205', 'found', 'electronics', 'Black earbuds in a case', 'Black', hall, current_date, m, true) returning id into f5;
  update public.items set status = 'deposited', desk_id = desk where id = f5;
  update public.items set status = 'matched' where id in (l5, f5);
  insert into public.item_private (item_id, serial_number, identifying_marks, exact_spot, is_demo)
    values (f5, 'DEMO-SN-7731', 'Long scratch on the lid', 'Front row, under a seat', true);
  insert into public.matches (lost_item_id, found_item_id, score, reasons, status, is_demo)
    values (l5, f5, 0.82, array['Same type of item', 'Same colour', 'Same area', 'Found the same day'], 'suggested', true);

  -- 6. wristwatch$blk$);
  if patched = src or position('f5 uuid' in patched) = 0 or position('DEMO-0205' in patched) = 0 then
    raise exception 'Could not update the demo data function';
  end if;
  execute patched;
end $do$;
revoke execute on function public.reset_demo_data() from public, anon, authenticated;
grant execute on function public.reset_demo_data() to service_role;