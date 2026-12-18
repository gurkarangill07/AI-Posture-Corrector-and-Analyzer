import { query } from './db';

type Friend = { id: number; displayName: string; username: string; email: string };
const fields = `u.id, u.email,u.username,coalesce(nullif(trim(u.name),''),u.username,u.email) AS "displayName"`;

export async function listFriends(owner: number) {
  return (
    await query<Friend>(
      `
 SELECT ${fields} FROM friend_links f JOIN users u ON f.friend_id=u.id
 WHERE f.owner_id=$1 ORDER BY f.created_at DESC,u.id`,
      [owner],
    )
  ).rows;
}

export async function addFriend(owner: number, identifier: string) {
  const isEmail = identifier.includes('@');
  const { rows } = await query<Friend>(
    `SELECT ${fields} FROM users u
   WHERE ${isEmail ? 'u.email' : 'lower(u.username)'}=$1 LIMIT 2`,
    [identifier.trim().toLowerCase()],
  );
  if (!rows.length) return { error: 'Account not found.', status: 404 };
  if (rows.length > 1)
    return { error: 'More than one person uses that username. Enter their email.', status: 409 };
  const friend = rows[0];
  if (friend.id === owner) return { error: 'You cannot add yourself.', status: 400 };
  const created = await query(
    'INSERT INTO friend_links(owner_id,friend_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
    [owner, friend.id],
  );
  return { friend, alreadyExists: !created.rowCount };
}
