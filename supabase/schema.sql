-- YartStudio Supabase Schema (Profiles, Projects, Collab Band Rooms)
-- Paste into Supabase Dashboard -> SQL Editor -> Run

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique not null,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles are viewable by everyone"
  on public.profiles for select
  using (true);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Automatically create a profile row whenever a user signs up via Email or Google
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  base_name text;
  base_handle text;
begin
  base_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(new.email, '@', 1),
    'Yart Creator'
  );
  base_handle := lower(regexp_replace(
    coalesce(new.raw_user_meta_data ->> 'handle', split_part(new.email, '@', 1), 'creator'),
    '[^a-zA-Z0-9_]',
    '',
    'g'
  ));
  if length(base_handle) < 2 then
    base_handle := 'creator';
  end if;

  insert into public.profiles (id, handle, display_name, avatar_url)
  values (
    new.id,
    base_handle || '_' || substr(new.id::text, 1, 4),
    base_name,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Projects & Revisions table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  collab_code text unique not null,
  bpm integer not null default 120,
  musical_key text not null default 'C min',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.projects enable row level security;

create policy "Owners can manage their own projects"
  on public.projects for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Authenticated users can read collab projects"
  on public.projects for select
  using (auth.role() = 'authenticated');
