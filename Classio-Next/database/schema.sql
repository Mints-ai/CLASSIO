CREATE TABLE IF NOT EXISTS classio_demo_sessions (
  id uuid PRIMARY KEY,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  revision integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS classio_demo_files (
  demo_id uuid NOT NULL,
  file_id text NOT NULL,
  mime_type text NOT NULL,
  content bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (demo_id, file_id)
);
