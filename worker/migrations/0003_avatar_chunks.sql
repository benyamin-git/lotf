-- Temporary chunks for small-request avatar uploads.
-- Rows are removed when an upload completes and expire after an hour otherwise.
CREATE TABLE avatar_chunks (
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  upload_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  total_chunks INTEGER NOT NULL,
  content_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, upload_id, chunk_index)
);
CREATE INDEX idx_avatar_chunks_profile_updated ON avatar_chunks(profile_id, updated_at);
