-- =====================================================
-- V3: Fix seeded admin password hash
-- =====================================================
-- The V1 seed used a placeholder BCrypt hash that did NOT actually correspond to the
-- documented "admin123" credential (it matched neither "admin123" nor "password"), so login
-- with the documented password was impossible. V1 is already applied, so its checksum cannot
-- change; this corrective migration replaces the hash with a real BCrypt(10) of "admin123".

UPDATE users
SET password_hash = '$2a$10$82VTfSdg2Id4ui9C/JHjz.jjoxFVyyiDrcSYZ0IQk8xychvIeIu02'
WHERE username = 'admin';
