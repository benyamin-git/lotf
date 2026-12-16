-- Fallback avatar storage when R2 is not configured.
-- Max upload is 1,000,000 bytes; base64 stays below D1's 2 MB row limit.
CREATE TABLE avatars (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  content_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
