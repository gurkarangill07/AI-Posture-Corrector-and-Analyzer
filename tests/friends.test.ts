import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { query } from '../lib/db';
import { listFriends, addFriend } from '../lib/friends';

test(
  'same-name friends remain separate and reflect profile changes',
  { skip: process.env.TEST_POSTGRES !== '1' },
  async () => {
    const key = randomUUID();
    const emails = ['owner', 'one', 'two'].map((domain) => key + '@' + domain + '.test');
    const { rows } = await query(
      'INSERT INTO users(email,username) SELECT e,$1 FROM unnest($2::text[]) e RETURNING id,email',
      [key, emails],
    );
    const owner = rows.find((r) => r.email === emails[0])!.id;
    try {
      assert.equal((await addFriend(owner, key)).status, 409);
      for (const email of emails.slice(1))
        assert.equal((await addFriend(owner, email)).alreadyExists, false);
      assert.equal((await addFriend(owner, emails[1])).alreadyExists, true);
      await query("UPDATE users SET name='Updated' WHERE email=$1", [emails[1]]);
      const friends = await listFriends(owner);
      assert.equal(friends.length, 2);
      assert.equal(friends.find((f) => f.email === emails[1])?.displayName, 'Updated');
    } finally {
      await query('DELETE FROM users WHERE email=ANY($1::text[])', [emails]);
    }
  },
);

test(
  'leaderboards ignore legacy scores and use only qualifying weekly measurements',
  { skip: process.env.TEST_POSTGRES !== '1' },
  async () => {
    const { getLeaderboard } = await import('../lib/db');
    const key = randomUUID();
    const {
      rows: [owner, friend],
    } = await query(
      'INSERT INTO users(email,username,score) VALUES ($1,$3,120),($2,$3,120) RETURNING id,email',
      [key + '@a.test', key + '@b.test', key],
    );
    try {
      await addFriend(owner.id, friend.email);
      assert.deepEqual(await getLeaderboard(owner.id), []);
      assert.ok(!(await getLeaderboard()).some((row) => row.name === key));
      await query(
        `INSERT INTO posture_observations
   SELECT $1,gen_random_uuid(),gen_random_uuid(),'Studying',now()-(i+1)*interval '5 seconds',now()-i*interval '5 seconds',i<=3,false
   FROM generate_series(1,12) i`,
        [friend.id],
      );
      assert.deepEqual(await getLeaderboard(owner.id), [{ name: key, score: 75 }]);
      assert.deepEqual(await getLeaderboard(friend.id), []);
    } finally {
      await query('DELETE FROM users WHERE username=$1', [key]);
    }
  },
);
