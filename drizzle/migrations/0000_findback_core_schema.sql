
-- ===== enums
create type public.app_role as enum ('user','mediator','admin');
create type public.item_kind as enum ('lost','found');
create type public.item_category as enum ('bag','electronics','clothing','keys','id_card','valuable','book','bottle','other');
create type public.item_status as enum ('reported','deposited','matched','verifying','approved','ready_for_pickup','closed','disputed');
create type public.match_status as enum ('suggested','confirmed','rejected');
create type public.claim_status as enum ('awaiting_answers','in_review','approved','ready_for_pickup','collected','rejected','disputed');
create type public.dispute_status as enum ('open','resolved');

-- ===== profiles and roles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'New member',
  campus text,
  is_demo boolean not null default false,
  demo_key text unique,
  created_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant update (display_name, campus) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role in ('mediator','admin'))
$$;
create or replace function public.is_demo_user()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_demo from public.profiles where id = auth.uid()), false)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.is_staff() from public, anon;
revoke execute on function public.is_demo_user() from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.is_staff() to authenticated, service_role;
grant execute on function public.is_demo_user() to authenticated, service_role;

create policy "Read own profile, staff read same side" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or ((select public.is_staff()) and is_demo = (select public.is_demo_user())));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Read own roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create table public.profile_private (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone text,
  contact_email text,
  face_photo_path text,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profile_private to authenticated;
grant all on public.profile_private to service_role;
alter table public.profile_private enable row level security;
create policy "Owner and admins read private profile" on public.profile_private for select to authenticated
  using (user_id = (select auth.uid())
    or ((select public.has_role((select auth.uid()), 'admin')) and is_demo = (select public.is_demo_user())));
create policy "Owner adds private profile" on public.profile_private for insert to authenticated
  with check (user_id = (select auth.uid()) and is_demo = (select public.is_demo_user()));
create policy "Owner updates private profile" on public.profile_private for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and is_demo = (select public.is_demo_user()));

-- ===== settings
create table public.app_settings (
  id boolean primary key default true check (id),
  demo_mode boolean not null default true,
  updated_at timestamptz not null default now()
);
grant select on public.app_settings to anon, authenticated;
grant update (demo_mode, updated_at) on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
alter table public.app_settings enable row level security;
create policy "Anyone reads settings" on public.app_settings for select to anon, authenticated using (true);
create policy "Real admins change settings" on public.app_settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')) and not (select public.is_demo_user()))
  with check ((select public.has_role((select auth.uid()), 'admin')) and not (select public.is_demo_user()));
insert into public.app_settings (id, demo_mode) values (true, true);

-- ===== locations
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'area' check (kind in ('desk','area')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
grant select on public.locations to authenticated;
grant all on public.locations to service_role;
alter table public.locations enable row level security;
create policy "Signed-in people read locations on their side" on public.locations for select to authenticated
  using (is_demo = (select public.is_demo_user()));

-- ===== items
create sequence public.item_tag_seq start 1001;
create table public.items (
  id uuid primary key default gen_random_uuid(),
  tag_no text not null unique default ('FB-' || lpad(nextval('public.item_tag_seq')::text, 5, '0')),
  kind public.item_kind not null,
  category public.item_category not null default 'other',
  title text not null,
  colour text,
  area_id uuid references public.locations(id) on delete set null,
  happened_on date not null default current_date,
  status public.item_status not null default 'reported',
  high_value boolean not null default false,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  desk_id uuid references public.locations(id) on delete set null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_reporter_idx on public.items (reporter_id, created_at desc);
create index items_status_idx on public.items (status);
create index items_area_idx on public.items (area_id);
create index items_desk_idx on public.items (desk_id);
grant select on public.items to authenticated;
grant all on public.items to service_role;
grant usage on sequence public.item_tag_seq to service_role;
alter table public.items enable row level security;
create policy "Reporter and staff read items" on public.items for select to authenticated
  using (is_demo = (select public.is_demo_user())
    and (reporter_id = (select auth.uid()) or (select public.is_staff())));

create table public.item_private (
  item_id uuid primary key references public.items(id) on delete cascade,
  serial_number text,
  contents text,
  identifying_marks text,
  exact_spot text,
  is_demo boolean not null default false
);
grant select on public.item_private to authenticated;
grant all on public.item_private to service_role;
alter table public.item_private enable row level security;
create policy "Reporter and staff read private item details" on public.item_private for select to authenticated
  using (is_demo = (select public.is_demo_user())
    and ((select public.is_staff())
      or item_id in (select id from public.items where reporter_id = (select auth.uid()))));

create table public.item_photos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  storage_path text not null,
  safe_to_show boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index item_photos_item_idx on public.item_photos (item_id);
grant select on public.item_photos to authenticated;
grant all on public.item_photos to service_role;
alter table public.item_photos enable row level security;
create policy "Reporter and staff read item photos" on public.item_photos for select to authenticated
  using (is_demo = (select public.is_demo_user())
    and ((select public.is_staff())
      or item_id in (select id from public.items where reporter_id = (select auth.uid()))));

-- ===== matches, claims, answers, codes, disputes
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  lost_item_id uuid not null references public.items(id) on delete cascade,
  found_item_id uuid not null references public.items(id) on delete cascade,
  score numeric(4,3) not null check (score >= 0 and score <= 1),
  reasons text[] not null default '{}',
  status public.match_status not null default 'suggested',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (lost_item_id, found_item_id)
);
create index matches_found_idx on public.matches (found_item_id);
grant select on public.matches to authenticated;
grant all on public.matches to service_role;
alter table public.matches enable row level security;
create policy "Staff and the lost item's reporter read matches" on public.matches for select to authenticated
  using (is_demo = (select public.is_demo_user())
    and ((select public.is_staff())
      or lost_item_id in (select id from public.items where reporter_id = (select auth.uid()))));

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  match_id uuid references public.matches(id) on delete set null,
  found_item_id uuid not null references public.items(id) on delete cascade,
  claimant_id uuid not null references public.profiles(id) on delete cascade,
  status public.claim_status not null default 'awaiting_answers',
  needs_admin_approval boolean not null default false,
  approved_by uuid references public.profiles(id) on delete set null,
  admin_approved_by uuid references public.profiles(id) on delete set null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index claims_claimant_idx on public.claims (claimant_id, created_at desc);
create index claims_found_idx on public.claims (found_item_id);
create index claims_match_idx on public.claims (match_id);
create index claims_status_idx on public.claims (status);
grant select on public.claims to authenticated;
grant all on public.claims to service_role;
alter table public.claims enable row level security;
create policy "Claimant and staff read claims" on public.claims for select to authenticated
  using (is_demo = (select public.is_demo_user())
    and (claimant_id = (select auth.uid()) or (select public.is_staff())));

create table public.claim_answers (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims(id) on delete cascade,
  question text not null,
  answer text,
  position int not null default 1,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index claim_answers_claim_idx on public.claim_answers (claim_id);
grant select on public.claim_answers to authenticated;
grant all on public.claim_answers to service_role;
alter table public.claim_answers enable row level security;
create policy "Claimant and staff read answers" on public.claim_answers for select to authenticated
  using (is_demo = (select public.is_demo_user())
    and ((select public.is_staff())
      or claim_id in (select id from public.claims where claimant_id = (select auth.uid()))));

create table public.pickup_codes (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.claims(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
grant all on public.pickup_codes to service_role;
alter table public.pickup_codes enable row level security;
-- no policies and no grants for app users: codes are checked on the server only

create table public.custody_events (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  action text not null,
  from_status public.item_status,
  to_status public.item_status,
  from_desk_id uuid references public.locations(id) on delete set null,
  to_desk_id uuid references public.locations(id) on delete set null,
  actor_id uuid,
  note text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index custody_events_item_idx on public.custody_events (item_id, created_at desc);
create index custody_events_created_idx on public.custody_events (created_at desc);
grant select on public.custody_events to authenticated;
grant all on public.custody_events to service_role;
alter table public.custody_events enable row level security;
create policy "Staff read custody log" on public.custody_events for select to authenticated
  using (is_demo = (select public.is_demo_user()) and (select public.is_staff()));

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims(id) on delete cascade,
  raised_by uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  status public.dispute_status not null default 'open',
  resolution text,
  resolved_by uuid references public.profiles(id) on delete set null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index disputes_claim_idx on public.disputes (claim_id);
create index disputes_raised_by_idx on public.disputes (raised_by);
create index disputes_status_idx on public.disputes (status);
grant select on public.disputes to authenticated;
grant all on public.disputes to service_role;
alter table public.disputes enable row level security;
create policy "Raiser and admins read disputes" on public.disputes for select to authenticated
  using (is_demo = (select public.is_demo_user())
    and (raised_by = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin'))));

-- ===== triggers
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New member'))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'user')
  on conflict (user_id, role) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.items_before_write()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.category in ('id_card','valuable') then new.high_value := true; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger items_before_write before insert or update on public.items
  for each row execute function public.items_before_write();

create or replace function public.log_custody_event()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.custody_events (item_id, action, to_status, to_desk_id, actor_id, is_demo)
    values (new.id, 'reported', new.status, new.desk_id, auth.uid(), new.is_demo);
  elsif new.status is distinct from old.status or new.desk_id is distinct from old.desk_id then
    insert into public.custody_events (item_id, action, from_status, to_status, from_desk_id, to_desk_id, actor_id, is_demo)
    values (new.id,
      case when new.status is distinct from old.status then new.status::text else 'moved' end,
      old.status, new.status, old.desk_id, new.desk_id, auth.uid(), new.is_demo);
  end if;
  return new;
end $$;
create trigger items_log_custody after insert or update on public.items
  for each row execute function public.log_custody_event();

create or replace function public.guard_claim()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_high boolean;
begin
  select (high_value or category in ('id_card','valuable')) into v_high
  from public.items where id = new.found_item_id;
  new.needs_admin_approval := coalesce(v_high, false);
  new.updated_at := now();
  if new.status in ('approved','ready_for_pickup','collected') then
    if not exists (select 1 from public.claim_answers
                   where claim_id = new.id and answer is not null and btrim(answer) <> '') then
      raise exception 'Ownership questions must be answered before an item is released';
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
create trigger claims_guard before insert or update on public.claims
  for each row execute function public.guard_claim();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.items_before_write() from public, anon, authenticated;
revoke execute on function public.log_custody_event() from public, anon, authenticated;
revoke execute on function public.guard_claim() from public, anon, authenticated;

-- ===== face photos: each person reads and writes only their own folder
create policy "Owner reads own face photo" on storage.objects for select to authenticated
  using (bucket_id = 'face-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner adds own face photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'face-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner replaces own face photo" on storage.objects for update to authenticated
  using (bucket_id = 'face-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'face-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===== demo data reset (fictional rows only; server-only)
create or replace function public.reset_demo_data()
returns void language plpgsql security definer set search_path = public as $$
declare
  u uuid; m uuid; a uuid;
  desk uuid; lib uuid; hall uuid; gym uuid; cafe uuid;
  l1 uuid; f1 uuid; l2 uuid; f2 uuid; f3 uuid; l4 uuid; f4 uuid; l5 uuid; f6 uuid;
  m1 uuid; m2 uuid; m4 uuid;
  c1 uuid; c2 uuid; c4 uuid; c6 uuid;
begin
  select id into u from public.profiles where demo_key = 'user';
  select id into m from public.profiles where demo_key = 'mediator';
  select id into a from public.profiles where demo_key = 'admin';
  if u is null or m is null or a is null then
    raise exception 'Demo accounts are not set up yet';
  end if;

  delete from public.disputes where is_demo;
  delete from public.pickup_codes where is_demo;
  delete from public.claim_answers where is_demo;
  delete from public.claims where is_demo;
  delete from public.matches where is_demo;
  delete from public.custody_events where is_demo;
  delete from public.item_photos where is_demo;
  delete from public.item_private where is_demo;
  delete from public.items where is_demo;
  delete from public.locations where is_demo;

  update public.profiles set display_name = 'Asha (demo student)', campus = 'Northfield (demo campus)' where id = u;
  update public.profiles set display_name = 'Desk B (demo mediator)', campus = 'Northfield (demo campus)' where id = m;
  update public.profiles set display_name = 'Help desk lead (demo admin)', campus = 'Northfield (demo campus)' where id = a;
  insert into public.profile_private (user_id, phone, contact_email, is_demo) values
    (u, '000-555-0101', 'asha@demo.findback.invalid', true),
    (m, '000-555-0102', 'desk-b@demo.findback.invalid', true),
    (a, '000-555-0103', 'lead@demo.findback.invalid', true)
  on conflict (user_id) do update set phone = excluded.phone, contact_email = excluded.contact_email,
    face_photo_path = null, is_demo = true, updated_at = now();

  insert into public.locations (name, kind, is_demo) values ('Help desk, Student Centre', 'desk', true) returning id into desk;
  insert into public.locations (name, kind, is_demo) values ('Library', 'area', true) returning id into lib;
  insert into public.locations (name, kind, is_demo) values ('Lecture Hall 2', 'area', true) returning id into hall;
  insert into public.locations (name, kind, is_demo) values ('Sports centre', 'area', true) returning id into gym;
  insert into public.locations (name, kind, is_demo) values ('Canteen', 'area', true) returning id into cafe;

  -- 1. backpack: matched, owner still has questions to answer
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0101', 'lost', 'bag', 'Grey canvas backpack', 'Grey', lib, current_date - 3, u, true) returning id into l1;
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0201', 'found', 'bag', 'Grey backpack', 'Grey', lib, current_date - 3, m, true) returning id into f1;
  update public.items set status = 'deposited', desk_id = desk where id = f1;
  update public.items set status = 'matched' where id in (l1, f1);
  update public.items set status = 'verifying' where id in (l1, f1);
  insert into public.item_private (item_id, contents, identifying_marks, exact_spot, is_demo) values
    (l1, 'Notebook, calculator, green pencil case', 'Enamel pin of a fox on the front pocket', 'Second floor, window desks', true),
    (f1, 'Notebook, calculator, pencil case', 'Fox pin on front pocket', 'Left under a window desk, second floor', true);
  insert into public.matches (lost_item_id, found_item_id, score, reasons, status, is_demo)
    values (l1, f1, 0.86, array['Same category and colour', 'Same area', 'Reported the same day'], 'suggested', true) returning id into m1;
  insert into public.claims (match_id, found_item_id, claimant_id, status, is_demo)
    values (m1, f1, u, 'awaiting_answers', true) returning id into c1;
  insert into public.claim_answers (claim_id, question, position, is_demo) values
    (c1, 'What is pinned to the front pocket?', 1, true),
    (c1, 'Name two things inside the bag.', 2, true);

  -- 2. water bottle: approved, ready for pickup
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0102', 'lost', 'bottle', 'Blue steel water bottle', 'Blue', gym, current_date - 6, u, true) returning id into l2;
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0202', 'found', 'bottle', 'Blue metal bottle', 'Blue', gym, current_date - 5, m, true) returning id into f2;
  update public.items set status = 'deposited', desk_id = desk where id = f2;
  update public.items set status = 'matched' where id in (l2, f2);
  update public.items set status = 'verifying' where id in (l2, f2);
  insert into public.item_private (item_id, identifying_marks, exact_spot, is_demo) values
    (l2, 'Sticker of a mountain, dent near the base', 'Changing room bench', true),
    (f2, 'Mountain sticker, small dent', 'Bench in changing room 1', true);
  insert into public.matches (lost_item_id, found_item_id, score, reasons, status, is_demo)
    values (l2, f2, 0.91, array['Same category and colour', 'Same area', 'Found one day later'], 'confirmed', true) returning id into m2;
  insert into public.claims (match_id, found_item_id, claimant_id, status, is_demo)
    values (m2, f2, u, 'in_review', true) returning id into c2;
  insert into public.claim_answers (claim_id, question, answer, position, is_demo) values
    (c2, 'What sticker is on the bottle?', 'A mountain', 1, true),
    (c2, 'Is there any damage?', 'A dent near the bottom', 2, true);
  update public.claims set approved_by = m, status = 'ready_for_pickup' where id = c2;
  update public.items set status = 'approved' where id in (l2, f2);
  update public.items set status = 'ready_for_pickup' where id in (l2, f2);
  insert into public.pickup_codes (claim_id, code_hash, expires_at, is_demo)
    values (c2, md5('demo-pickup-code'), now() + interval '2 days', true);

  -- 3. keys: found by the demo student, not yet handed in
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0203', 'found', 'keys', 'Keys on a red lanyard', 'Red', hall, current_date - 1, u, true) returning id into f3;
  insert into public.item_private (item_id, identifying_marks, exact_spot, is_demo)
    values (f3, 'Three keys and a bottle-opener fob', 'Back row, seat by the aisle', true);

  -- 4. student ID card: answers given, waiting for admin approval
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0104', 'lost', 'id_card', 'Student ID card', 'White', cafe, current_date - 2, u, true) returning id into l4;
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0204', 'found', 'id_card', 'Student ID card', 'White', cafe, current_date - 2, m, true) returning id into f4;
  update public.items set status = 'deposited', desk_id = desk where id = f4;
  update public.items set status = 'matched' where id in (l4, f4);
  update public.items set status = 'verifying' where id in (l4, f4);
  insert into public.item_private (item_id, serial_number, identifying_marks, exact_spot, is_demo) values
    (l4, 'NF-DEMO-204417', 'In a clear sleeve with a bus pass', 'Tray return', true),
    (f4, 'NF-DEMO-204417', 'Clear sleeve, bus pass behind', 'On a tray at the return rack', true);
  insert into public.matches (lost_item_id, found_item_id, score, reasons, status, is_demo)
    values (l4, f4, 0.97, array['Card number matches', 'Same area', 'Reported the same day'], 'confirmed', true) returning id into m4;
  insert into public.claims (match_id, found_item_id, claimant_id, status, is_demo)
    values (m4, f4, u, 'in_review', true) returning id into c4;
  insert into public.claim_answers (claim_id, question, answer, position, is_demo) values
    (c4, 'What else is in the sleeve?', 'My bus pass', 1, true),
    (c4, 'What are the last four digits on the card?', '4417', 2, true);
  update public.claims set approved_by = m where id = c4;

  -- 5. earbuds: reported, no match yet
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0105', 'lost', 'electronics', 'Black earbuds case', 'Black', hall, current_date, u, true) returning id into l5;
  insert into public.item_private (item_id, serial_number, identifying_marks, is_demo)
    values (l5, 'DEMO-SN-7731', 'Scratch across the lid', true);

  -- 6. wristwatch: claim turned down, dispute open
  insert into public.items (tag_no, kind, category, title, colour, area_id, happened_on, reporter_id, is_demo)
    values ('DEMO-0206', 'found', 'valuable', 'Silver wristwatch', 'Silver', gym, current_date - 8, m, true) returning id into f6;
  update public.items set status = 'deposited', desk_id = desk where id = f6;
  insert into public.item_private (item_id, identifying_marks, exact_spot, is_demo)
    values (f6, 'Engraving on the back: "R.K. 2019"', 'Locker 14, left open', true);
  insert into public.claims (found_item_id, claimant_id, status, is_demo)
    values (f6, u, 'in_review', true) returning id into c6;
  insert into public.claim_answers (claim_id, question, answer, position, is_demo) values
    (c6, 'What is engraved on the back?', 'Initials and a year', 1, true);
  update public.claims set status = 'disputed' where id = c6;
  update public.items set status = 'disputed' where id = f6;
  insert into public.disputes (claim_id, raised_by, reason, is_demo)
    values (c6, u, 'My answer about the engraving was marked as too vague. I can describe the strap and the box.', true);
end $$;
revoke execute on function public.reset_demo_data() from public, anon, authenticated;
grant execute on function public.reset_demo_data() to service_role;
