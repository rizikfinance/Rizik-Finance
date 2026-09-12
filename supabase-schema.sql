-- Rizik Finance Cloud Database v3
-- Run this ENTIRE file in Supabase SQL Editor.

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income','expense','people')),
  date date not null,
  amount numeric(14,2) not null default 0,
  source text,
  category text,
  person text,
  note text,
  status text,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target numeric(14,2) not null default 0,
  saved numeric(14,2) not null default 0,
  deadline date,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  updated_at timestamptz not null default now()
);

alter table public.transactions enable row level security;
alter table public.savings_goals enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "Users manage own transactions" on public.transactions;
drop policy if exists "Users manage own savings goals" on public.savings_goals;
drop policy if exists "Users manage own profile" on public.profiles;

create policy "Users manage own transactions" on public.transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own savings goals" on public.savings_goals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own profile" on public.profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists transactions_user_date_idx on public.transactions(user_id, date);
create index if not exists goals_user_idx on public.savings_goals(user_id);

-- Profile-picture storage bucket.
insert into storage.buckets (id, name, public)
values ('profile-avatars','profile-avatars',true)
on conflict (id) do update set public = true;

drop policy if exists "Profile avatars public read" on storage.objects;
drop policy if exists "Users upload own avatar" on storage.objects;
drop policy if exists "Users update own avatar" on storage.objects;
drop policy if exists "Users delete own avatar" on storage.objects;

create policy "Profile avatars public read" on storage.objects for select using (bucket_id = 'profile-avatars');
create policy "Users upload own avatar" on storage.objects for insert to authenticated with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update own avatar" on storage.objects for update to authenticated using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete own avatar" on storage.objects for delete to authenticated using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Rizik Finance v5 Pro features
create table if not exists public.budgets (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 year int not null, month int not null, category text not null, amount numeric(14,2) not null default 0,
 currency text not null default 'BDT', created_at timestamptz not null default now(), unique(user_id,year,month,category,currency)
);
create table if not exists public.bills (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 name text not null, amount numeric(14,2) not null default 0, due_date date not null, frequency text not null default 'once',
 status text not null default 'pending', currency text not null default 'BDT', notes text, created_at timestamptz not null default now()
);
create table if not exists public.recurring_rules (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 type text not null check(type in ('income','expense')), label text not null, amount numeric(14,2) not null,
 category text, source text, day_of_month int not null default 1, frequency text not null default 'monthly',
 start_date date not null, next_run date not null, active boolean not null default true, currency text not null default 'BDT', created_at timestamptz not null default now()
);
create table if not exists public.net_worth_items (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 name text not null, kind text not null check(kind in ('asset','liability')), amount numeric(14,2) not null default 0,
 currency text not null default 'BDT', created_at timestamptz not null default now()
);
create table if not exists public.family_members (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 member_email text not null, role text not null default 'viewer', status text not null default 'pending', created_at timestamptz not null default now()
);
create table if not exists public.user_settings (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 base_currency text not null default 'BDT', notifications boolean not null default true, budget_alerts boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id)
);

alter table public.budgets enable row level security;
alter table public.bills enable row level security;
alter table public.recurring_rules enable row level security;
alter table public.net_worth_items enable row level security;
alter table public.family_members enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "Users manage own budgets" on public.budgets;
drop policy if exists "Users manage own bills" on public.bills;
drop policy if exists "Users manage own recurring rules" on public.recurring_rules;
drop policy if exists "Users manage own net worth" on public.net_worth_items;
drop policy if exists "Users manage own family members" on public.family_members;
drop policy if exists "Users manage own settings" on public.user_settings;
create policy "Users manage own budgets" on public.budgets for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy "Users manage own bills" on public.bills for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy "Users manage own recurring rules" on public.recurring_rules for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy "Users manage own net worth" on public.net_worth_items for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy "Users manage own family members" on public.family_members for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy "Users manage own settings" on public.user_settings for all using(auth.uid()=user_id) with check(auth.uid()=user_id);


-- Rizik Finance v7: savings-first planning fields.
alter table if exists public.user_settings add column if not exists savings_target numeric default 5000;
alter table if exists public.user_settings add column if not exists savings_rate_target numeric default 20;
alter table if exists public.user_settings add column if not exists payday integer default 1;
alter table if exists public.user_settings add column if not exists emergency_target numeric default 0;
alter table if exists public.user_settings add column if not exists no_spend_target integer default 8;
