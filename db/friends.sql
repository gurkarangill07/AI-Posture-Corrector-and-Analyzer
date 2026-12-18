CREATE TABLE IF NOT EXISTS friend_links (
 owner_id integer REFERENCES users(id) ON DELETE CASCADE,
 friend_id integer REFERENCES users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (owner_id,friend_id),
 CHECK (owner_id <> friend_id)
);
-- Recover only links with both account emails available. Preserve legacy rows.
INSERT INTO friend_links(owner_id,friend_id)
 SELECT owner.id,friend.id FROM friends f
 JOIN users owner ON owner.email=lower(btrim(f.name))
 JOIN users friend ON friend.email=lower(btrim(f.email))
 WHERE owner.id<>friend.id ON CONFLICT DO NOTHING;
