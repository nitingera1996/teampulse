-- TeamPulse — Service Feedback Triage schema

-- =========================================================
-- Organizer profiles (extends Supabase auth.users)
-- =========================================================
create table if not exists organizer_profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  created_at   timestamptz not null default now()
);

create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.organizer_profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- =========================================================
-- Sessions (a feedback round owned by a service owner)
--   status: draft | collecting | triaging | published | closed
--   mode: async | live
--   triage_mode: manual | ai
-- =========================================================
create table if not exists sessions (
  id                     uuid primary key default gen_random_uuid(),
  organizer_id           uuid not null references auth.users(id) on delete cascade,
  code                   text not null unique,
  name                   text not null,
  description            text not null default '',
  status                 text not null default 'draft',
  mode                   text not null default 'async',
  triage_mode            text not null default 'manual',
  current_question_index integer not null default 0,
  settings               jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index if not exists idx_sessions_code on sessions(code);
create index if not exists idx_sessions_organizer on sessions(organizer_id);

-- =========================================================
-- Session questions (free-text prompts, ordered)
-- =========================================================
create table if not exists session_questions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references sessions(id) on delete cascade,
  sort_order  integer not null,
  text        text not null,
  description text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists idx_session_questions_session on session_questions(session_id, sort_order);

-- =========================================================
-- Participants (anonymous team members joining by code)
-- =========================================================
create table if not exists participants (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references sessions(id) on delete cascade,
  name           text not null,
  last_active_at timestamptz not null default now(),
  created_at     timestamptz not null default now()
);

create index if not exists idx_participants_session on participants(session_id);

-- =========================================================
-- Clusters (merged groups of similar answers, manual or AI)
-- =========================================================
create table if not exists clusters (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references sessions(id) on delete cascade,
  question_id uuid not null references session_questions(id) on delete cascade,
  label       text not null default 'Untitled group',
  summary     text,
  source      text not null default 'manual',
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists idx_clusters_question on clusters(question_id, sort_order);

-- =========================================================
-- Answers (free-text responses; multiple per question allowed)
-- =========================================================
create table if not exists answers (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references sessions(id) on delete cascade,
  question_id    uuid not null references session_questions(id) on delete cascade,
  participant_id uuid references participants(id) on delete set null,
  text           text not null,
  cluster_id     uuid references clusters(id) on delete set null,
  is_unique      boolean not null default false,
  created_at     timestamptz not null default now()
);

create index if not exists idx_answers_question on answers(question_id);
create index if not exists idx_answers_session on answers(session_id);
create index if not exists idx_answers_cluster on answers(cluster_id);

-- =========================================================
-- Votes (upvote/downvote on answers)
-- =========================================================
create table if not exists votes (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references sessions(id) on delete cascade,
  answer_id      uuid not null references answers(id) on delete cascade,
  participant_id uuid not null references participants(id) on delete cascade,
  value          integer not null check (value in (-1, 1)),
  created_at     timestamptz not null default now(),
  unique(answer_id, participant_id)
);

create index if not exists idx_votes_answer on votes(answer_id);
create index if not exists idx_votes_session on votes(session_id);

-- =========================================================
-- RPC: generate a unique 6-char session code
-- =========================================================
create or replace function generate_session_code()
returns text as $$
declare
  new_code text;
  exists_already boolean;
begin
  loop
    new_code := upper(substr(md5(random()::text), 1, 6));
    select exists(select 1 from sessions where code = new_code) into exists_already;
    exit when not exists_already;
  end loop;
  return new_code;
end;
$$ language plpgsql security definer;

-- =========================================================
-- Realtime
-- =========================================================
alter publication supabase_realtime add table answers;
alter publication supabase_realtime add table votes;
alter publication supabase_realtime add table clusters;
alter publication supabase_realtime add table participants;
alter publication supabase_realtime add table sessions;

-- =========================================================
-- RLS
-- =========================================================
alter table organizer_profiles enable row level security;
alter table sessions enable row level security;
alter table session_questions enable row level security;
alter table participants enable row level security;
alter table clusters enable row level security;
alter table answers enable row level security;
alter table votes enable row level security;

-- organizer_profiles
create policy "Anyone can read profiles" on organizer_profiles for select using (true);
create policy "Users can update own profile" on organizer_profiles for update using (auth.uid() = id);
create policy "Trigger can insert profile" on organizer_profiles for insert with check (true);

-- sessions: owner CRUD, anyone can read (to join by code)
create policy "Anyone can read sessions" on sessions for select using (true);
create policy "Owners can insert sessions" on sessions for insert with check (auth.uid() = organizer_id);
create policy "Owners can update own sessions" on sessions for update using (auth.uid() = organizer_id);
create policy "Owners can delete own sessions" on sessions for delete using (auth.uid() = organizer_id);

-- session_questions: owner manages, anyone can read
create policy "Anyone can read session questions" on session_questions for select using (true);
create policy "Owners can insert session questions" on session_questions for insert with check (
  exists(select 1 from sessions where sessions.id = session_id and sessions.organizer_id = auth.uid())
);
create policy "Owners can update session questions" on session_questions for update using (
  exists(select 1 from sessions where sessions.id = session_id and sessions.organizer_id = auth.uid())
);
create policy "Owners can delete session questions" on session_questions for delete using (
  exists(select 1 from sessions where sessions.id = session_id and sessions.organizer_id = auth.uid())
);

-- participants: open (anonymous internal tool)
create policy "Anyone can read participants" on participants for select using (true);
create policy "Anyone can join" on participants for insert with check (true);
create policy "Anyone can update participants" on participants for update using (true);
create policy "Anyone can delete participants" on participants for delete using (true);

-- clusters: open read/write (host triages in-browser; AI uses service role)
create policy "Anyone can read clusters" on clusters for select using (true);
create policy "Anyone can insert clusters" on clusters for insert with check (true);
create policy "Anyone can update clusters" on clusters for update using (true);
create policy "Anyone can delete clusters" on clusters for delete using (true);

-- answers: open read/write
create policy "Anyone can read answers" on answers for select using (true);
create policy "Anyone can insert answers" on answers for insert with check (true);
create policy "Anyone can update answers" on answers for update using (true);
create policy "Anyone can delete answers" on answers for delete using (true);

-- votes: open read/write
create policy "Anyone can read votes" on votes for select using (true);
create policy "Anyone can insert votes" on votes for insert with check (true);
create policy "Anyone can update votes" on votes for update using (true);
create policy "Anyone can delete votes" on votes for delete using (true);
