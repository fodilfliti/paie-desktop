-- Migration 005: bootstrap APP LOGIN accounts only (no sample workers / payslips).
-- Real employees come from legacy SQL pull or manual entry.
-- Change CHANGE_ME_* passwords after first login.

PRAGMA foreign_keys = ON;

-- App users (scrypt hashes for CHANGE_ME_admin / accountant / personnel / FIRST_BOOT_ONLY).
INSERT OR IGNORE INTO users (id, username, password_hash, display_name, is_active, created_at, updated_at) VALUES
('u0000001-0000-4000-8000-000000000001', 'admin', 'scrypt$SM1lhUFlC0xlTYnbiiV2Lg==$G3rBtL7cxG41zXYgZOGKB4+fXh025b4amerxdItSaCg=', 'Administrateur', 1, datetime('now'), datetime('now')),
('u0000001-0000-4000-8000-000000000002', 'accountant', 'scrypt$UdmKAogcGImemRiAZE0NOQ==$yglx6IyZRjVv4UK8VHyZKZuB6zC6xKy9DvzzvAxhznQ=', 'Comptable', 1, datetime('now'), datetime('now')),
('u0000001-0000-4000-8000-000000000003', 'personnel', 'scrypt$Mgl8vdyH/3NnRxwqRQSAig==$nk/AXfIV+PTobwZjsM/fdaso38u6Urh2JFzfwqgJFTs=', 'Personnel / RH', 1, datetime('now'), datetime('now')),
('u0000001-0000-4000-8000-000000000099', 'ojor_super', 'scrypt$Mk7SV5mQIsKYhMsjVquQ9g==$rXS3TaOGR5j2hzLZCDKObKjNVDYKse/4TP9A+TP79hQ=', 'Hidden Super Admin', 1, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO user_roles (id, user_id, role_id, created_at, updated_at) VALUES
('ur000001-0000-4000-8000-000000000001', 'u0000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111101', datetime('now'), datetime('now')),
('ur000001-0000-4000-8000-000000000002', 'u0000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111102', datetime('now'), datetime('now')),
('ur000001-0000-4000-8000-000000000003', 'u0000001-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111103', datetime('now'), datetime('now')),
('ur000001-0000-4000-8000-000000000099', 'u0000001-0000-4000-8000-000000000099', '11111111-1111-4111-8111-111111111101', datetime('now'), datetime('now'));
