CREATE TABLE demo_enrolments (
  owner_id TEXT NOT NULL,
  admission_id TEXT NOT NULL,
  admission_json TEXT NOT NULL,
  enrolled_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, admission_id)
);
