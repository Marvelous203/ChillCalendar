-- Diễn đàn lịch trình du lịch — Giai đoạn 1 (MVP)
-- Mở rộng an toàn, không sửa bảng places cũ của phòng kèo.

create extension if not exists pg_trgm;

do $$ begin
  create type trip_status  as enum ('draft', 'published', 'hidden');
exception when duplicate_object then null; end $$;

do $$ begin
  create type stop_kind    as enum ('food', 'sight', 'stay', 'transport', 'shopping', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type cost_unit    as enum ('per_person', 'per_group');
exception when duplicate_object then null; end $$;

do $$ begin
  create type media_status as enum ('processing', 'ready', 'failed');
exception when duplicate_object then null; end $$;

alter table events
  add column if not exists source_trip_id uuid;

create table if not exists trips (
  id                   uuid primary key default gen_random_uuid(),
  author_id            uuid not null references auth.users(id) on delete cascade,
  author_name          text not null default 'Thành viên' check (char_length(author_name) between 1 and 60),
  slug                 text not null unique,
  title                text not null check (char_length(title) between 5 and 120),
  summary              text not null default '' check (char_length(summary) <= 500),
  destination          text not null default '' check (char_length(destination) <= 80),
  province             text not null default '' check (char_length(province) <= 60),
  days_count           smallint not null default 1 check (days_count between 1 and 30),
  party_size           smallint not null default 1 check (party_size between 1 and 50),
  travel_month         smallint check (travel_month between 1 and 12),
  tags                 text[] not null default '{}' check (cardinality(tags) <= 8),
  cover_media_id       uuid,
  status               trip_status not null default 'draft',
  is_sponsored         boolean not null default false,
  consent_accepted_at  timestamptz,
  total_per_person_vnd bigint,
  search_text          text not null default '',
  copied_from          uuid references trips(id) on delete set null,
  source_room_id       uuid references events(id) on delete set null,
  like_count           int not null default 0,
  save_count           int not null default 0,
  copy_count           int not null default 0,
  version              int not null default 1,
  published_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz
);

create table if not exists trip_days (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references trips(id) on delete cascade,
  day_index  smallint not null check (day_index >= 1),
  title      text not null default '' check (char_length(title) <= 120),
  note       text not null default '' check (char_length(note) <= 1000),
  unique (trip_id, day_index)
);

-- Dùng tên trip_places để không đụng bảng places hiện có của phòng kèo
create table if not exists trip_places (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 120),
  name_norm     text not null,
  address_text  text not null default '' check (char_length(address_text) <= 200),
  province      text not null default '' check (char_length(province) <= 60),
  map_url       text not null default '' check (char_length(map_url) <= 500),
  lat           numeric(9,6) check (lat between -90 and 90),
  lng           numeric(9,6) check (lng between -180 and 180),
  merged_into   uuid references trip_places(id) on delete set null,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists stops (
  id            uuid primary key default gen_random_uuid(),
  day_id        uuid not null references trip_days(id) on delete cascade,
  place_id      uuid references trip_places(id) on delete set null,
  position      int not null check (position >= 0),
  kind          stop_kind not null default 'other',
  start_time    text check (start_time is null or start_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  duration_min  smallint check (duration_min between 5 and 1440),
  note          text not null default '' check (char_length(note) <= 1000),
  rating        smallint check (rating between 1 and 5),
  unique (day_id, position) deferrable initially deferred
);

create table if not exists costs (
  id              uuid primary key default gen_random_uuid(),
  stop_id         uuid not null references stops(id) on delete cascade,
  label           text not null check (char_length(label) between 1 and 100),
  category        text not null default 'other' check (category in ('food', 'stay', 'transport', 'ticket', 'shopping', 'other')),
  amount_vnd      bigint check (amount_vnd between 0 and 1000000000),
  amount_max_vnd  bigint check (amount_max_vnd between 0 and 1000000000),
  unit            cost_unit not null default 'per_person',
  currency        char(3) not null default 'VND',
  price_date      date not null default current_date,
  check (amount_max_vnd is null or (amount_vnd is not null and amount_max_vnd >= amount_vnd))
);

create table if not exists trip_media (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users(id) on delete cascade,
  trip_id      uuid references trips(id) on delete cascade,
  stop_id      uuid references stops(id) on delete set null,
  client_id    uuid not null,
  storage_key  text not null check (char_length(storage_key) between 1 and 500),
  url          text not null check (char_length(url) between 1 and 500),
  status       media_status not null default 'ready',
  kind         text not null default 'photo' check (kind in ('photo', 'menu', 'bill')),
  width        int not null check (width > 0),
  height       int not null check (height > 0),
  placeholder  text not null default '',
  caption      text not null default '' check (char_length(caption) <= 200),
  position     int not null default 0,
  created_at   timestamptz not null default now(),
  unique (owner_id, client_id)
);

create table if not exists reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references auth.users(id) on delete cascade,
  target_type  text not null check (target_type in ('trip', 'comment', 'media', 'place')),
  target_id    uuid not null,
  reason       text not null check (char_length(reason) between 2 and 120),
  detail       text not null default '' check (char_length(detail) <= 500),
  status       text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at   timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

create table if not exists audit_log (
  id           bigserial primary key,
  actor_id     uuid,
  action       text not null,
  target_type  text not null,
  target_id    uuid not null,
  detail       jsonb,
  created_at   timestamptz not null default now()
);

create index if not exists trips_feed on trips (published_at desc, id desc)
  where status = 'published' and deleted_at is null;
create index if not exists trips_province_feed on trips (province, published_at desc, id desc)
  where status = 'published' and deleted_at is null;
create index if not exists trips_budget on trips (total_per_person_vnd)
  where status = 'published' and deleted_at is null;
create index if not exists trips_author on trips (author_id, updated_at desc)
  where deleted_at is null;
create index if not exists trips_tags on trips using gin (tags);
create index if not exists trips_search on trips using gin (search_text gin_trgm_ops);
create index if not exists trip_places_name_trgm on trip_places using gin (name_norm gin_trgm_ops);
create index if not exists stops_day on stops (day_id, position);
create index if not exists costs_stop on costs (stop_id);
create index if not exists trip_media_trip on trip_media (trip_id, position);
create index if not exists reports_target on reports (target_type, target_id) where status = 'open';

alter table trips       enable row level security;
alter table trip_days   enable row level security;
alter table trip_places enable row level security;
alter table stops       enable row level security;
alter table costs       enable row level security;
alter table trip_media  enable row level security;
alter table reports     enable row level security;
alter table audit_log   enable row level security;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
