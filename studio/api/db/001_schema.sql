CREATE TABLE IF NOT EXISTS studio_users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE studio_users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE studio_users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'owner';

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 80),
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, name)
);

CREATE TABLE IF NOT EXISTS listening_sessions (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  music_source TEXT NOT NULL CHECK (music_source IN ('spotify', 'apple', 'amazon', 'youtube-music')),
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS projects_owner_created_idx ON projects(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sessions_project_played_idx ON listening_sessions(project_id, played_at DESC);

CREATE TABLE IF NOT EXISTS project_events (
  id BIGSERIAL PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('project.created', 'session.created')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS project_events_project_created_idx ON project_events(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS preset_knowledge (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE,
  source_name TEXT NOT NULL CHECK (length(source_name) BETWEEN 1 AND 180),
  content TEXT NOT NULL CHECK (length(content) BETWEEN 20 AND 12000),
  embedding JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS preset_knowledge_owner_created_idx ON preset_knowledge(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS studio_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  byte_size INTEGER NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_usage (
  id BIGSERIAL PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE,
  feature TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  estimated_usd NUMERIC(12, 8) NOT NULL DEFAULT 0 CHECK (estimated_usd >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ai_usage_owner_created_idx ON ai_usage(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS studio_checkouts (
  session_id TEXT PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS studio_checkouts_owner_idx ON studio_checkouts(owner_id, created_at DESC);
