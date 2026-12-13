-- Unique, shareable SpendWise ID for every user (e.g. SWID-7K3M9Q).
-- Existing users are back-filled at application start-up.
ALTER TABLE users ADD COLUMN user_code VARCHAR(12);
CREATE UNIQUE INDEX uk_users_user_code ON users (user_code);

-- Fast lookup of the groups a user belongs to.
CREATE INDEX idx_split_group_members_user ON split_group_members (user_id);
