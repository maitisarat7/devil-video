-- ============================================================================
-- Video Studio (Devil Video) — Supabase PostgreSQL Schema
-- Tables: profiles, projects, media_assets
-- Includes auth.users auto-profile trigger, updated_at trigger & RLS policies
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES TABLE (linked 1:1 with Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  storage_used_bytes bigint not null default 0 check (storage_used_bytes >= 0),
  storage_limit_bytes bigint not null default 524288000 check (storage_limit_bytes >= 0), -- 500 MB default
  is_banned boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_email on public.profiles (email);
create index if not exists idx_profiles_role on public.profiles (role);

-- Automatically create profile row whenever a new user signs up via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, role, storage_used_bytes, storage_limit_bytes, is_banned)
  values (
    new.id,
    coalesce(new.email, ''),
    'user',
    0,
    524288000,
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. PROJECTS TABLE (replaces local projects/*.json in Cloud mode)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Untitled Project',
  timeline_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_user_updated on public.projects (user_id, updated_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute procedure public.set_updated_at();

-- 3. MEDIA ASSETS TABLE (Cloudflare R2 file tracking & quota accounting)
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  r2_key text not null unique, -- e.g. users/{user_id}/{filename}
  file_size_bytes bigint not null default 0 check (file_size_bytes >= 0),
  mime_type text not null default 'application/octet-stream',
  created_at timestamptz not null default now()
);

create index if not exists idx_media_assets_user on public.media_assets (user_id, created_at desc);

-- Atomic storage quota increment/decrement helpers (for FastAPI service_role RPC)
create or replace function public.adjust_profile_storage(p_user_id uuid, p_delta bigint)
returns bigint
language plpgsql
security definer set search_path = public
as $$
declare
  next_used bigint;
begin
  update public.profiles
  set storage_used_bytes = greatest(0, storage_used_bytes + p_delta)
  where id = p_user_id
  returning storage_used_bytes into next_used;
  return coalesce(next_used, 0);
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.media_assets enable row level security;

-- Helper function to check admin role without recursive RLS loops
create or replace function public.is_admin(uid uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = uid and role = 'admin' and is_banned = false
  );
$$;

-- Profiles policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin(auth.uid()));

drop policy if exists "Admins can update any profile" on public.profiles;
create policy "Admins can update any profile"
  on public.profiles for update
  using (public.is_admin(auth.uid()));

-- Projects policies
drop policy if exists "Users manage own projects" on public.projects;
create policy "Users manage own projects"
  on public.projects for all
  using (auth.uid() = user_id or public.is_admin(auth.uid()))
  with check (auth.uid() = user_id or public.is_admin(auth.uid()));

-- Media assets policies
drop policy if exists "Users manage own media assets" on public.media_assets;
create policy "Users manage own media assets"
  on public.media_assets for all
  using (auth.uid() = user_id or public.is_admin(auth.uid()))
  with check (auth.uid() = user_id or public.is_admin(auth.uid()));
