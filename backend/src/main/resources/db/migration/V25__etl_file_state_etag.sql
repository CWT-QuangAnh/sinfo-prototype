-- V25: track the OneDrive eTag so a poll can skip unchanged remote files without downloading.
ALTER TABLE etl_file_state ADD COLUMN etag VARCHAR(200);
