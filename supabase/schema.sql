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

-- ============================================================
-- Collab Redesign: Members, Username Invites & Notifications
-- ============================================================

-- Index for fast username / handle search
create index if not exists profiles_handle_lower_idx
  on public.profiles (lower(handle));

-- Project collaborators (owner, editor, viewer)
create table if not exists public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

alter table public.project_members enable row level security;

-- Helper to check project membership without triggering RLS recursion (42P17)
create or replace function public.is_project_member(p_project_id uuid, p_roles text[] default array['owner', 'editor', 'viewer'])
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members pm
    where pm.project_id = p_project_id
      and pm.user_id = auth.uid()
      and pm.role = any(p_roles)
  );
$$;

drop policy if exists "Members can view project membership" on public.project_members;
create policy "Members can view project membership"
  on public.project_members for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.projects p
      where p.id = project_members.project_id and p.owner_id = auth.uid()
    )
    or public.is_project_member(project_members.project_id)
  );

drop policy if exists "Project owners can manage members" on public.project_members;
create policy "Project owners can manage members"
  on public.project_members for all
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_members.project_id and p.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      where p.id = project_members.project_id and p.owner_id = auth.uid()
    )
  );

-- Allow invited editors to update shared projects without RLS recursion
drop policy if exists "Project editors can update shared projects" on public.projects;
create policy "Project editors can update shared projects"
  on public.projects for update
  using (
    public.is_project_member(projects.id, array['owner', 'editor'])
  );

-- Invites by username
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('editor', 'viewer')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (project_id, to_user)
);

alter table public.invites enable row level security;

create policy "Users can view invites they sent or received"
  on public.invites for select
  using (auth.uid() = from_user or auth.uid() = to_user);

create policy "Project owners can send invites"
  on public.invites for insert
  with check (
    auth.uid() = from_user
    and exists (
      select 1 from public.projects p
      where p.id = invites.project_id and p.owner_id = auth.uid()
    )
  );

create policy "Invitees can respond to their invites"
  on public.invites for update
  using (auth.uid() = to_user)
  with check (auth.uid() = to_user);

-- Notifications (live-updated via Supabase Realtime)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;

create policy "Users can view their own notifications"
  on public.notifications for select
  using (auth.uid() = user_id);

create policy "Users can mark their own notifications read"
  on public.notifications for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Authenticated users can send notifications"
  on public.notifications for insert
  with check (auth.role() = 'authenticated');

-- Enable Realtime on notifications & invites
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.invites;

-- Allow invitees to accept an invite and join project_members atomically
create or replace function public.accept_project_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  v_invite record;
begin
  select * into v_invite
  from public.invites
  where id = p_invite_id and to_user = auth.uid() and status = 'pending';

  if not found then
    raise exception 'Invite not found or already handled';
  end if;

  update public.invites
  set status = 'accepted', responded_at = now()
  where id = p_invite_id;

  insert into public.project_members (project_id, user_id, role)
  values (v_invite.project_id, auth.uid(), v_invite.role)
  on conflict (project_id, user_id) do update set role = excluded.role;

  return v_invite.project_id;
end;
$$;

-- ============================================================
-- Shared Online Track Comments (Home + Feed live sync)
-- ============================================================
create table if not exists public.track_comments (
  id uuid primary key default gen_random_uuid(),
  track_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  author_handle text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists track_comments_track_idx
  on public.track_comments (track_id, created_at desc);

alter table public.track_comments enable row level security;

create policy "Anyone can view track comments"
  on public.track_comments for select
  using (true);

create policy "Authenticated users can post track comments"
  on public.track_comments for insert
  with check (auth.uid() = user_id);

create policy "Users can delete their own track comments"
  on public.track_comments for delete
  using (auth.uid() = user_id);

alter publication supabase_realtime add table public.track_comments;

