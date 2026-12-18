import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { query, getCoachChatHistory, saveCoachChatMessage } from '../lib/db';

test('database failures never become successful empty reads or writes', async (t) => {
  t.mock.method(Pool.prototype, 'query', async () => {
    throw new Error('offline');
  });
  await assert.rejects(query('select 1'), /offline/);
  await assert.rejects(getCoachChatHistory({ userId: 'user@example.test' }), /offline/);
  await assert.rejects(
    saveCoachChatMessage({ userId: 'user@example.test', question: 'hello', answer: 'hi' }),
    /offline/,
  );
});

test(
  'coach history stays associated with its original account',
  { skip: process.env.TEST_POSTGRES !== '1' },
  async () => {
    const { getLatestCoachWeeklyRecommendation, upsertCoachWeeklyRecommendation } =
      await import('../lib/db');
    const userId = crypto.randomUUID() + '@example.test';
    try {
      await query('INSERT INTO users(email) VALUES ($1)', [userId]);
      await saveCoachChatMessage({ userId, question: 'hello', answer: 'hi' });
      await upsertCoachWeeklyRecommendation({ userId, recommendation: 'test' });
      assert.equal((await getCoachChatHistory({ userId })).length, 1);
      assert.equal((await getLatestCoachWeeklyRecommendation(userId))?.recommendation, 'test');
      await query('DELETE FROM users WHERE email=$1', [userId]);
      await query('INSERT INTO users(email) VALUES ($1)', [userId]);
      assert.deepEqual(await getCoachChatHistory({ userId }), []);
      assert.equal(await getLatestCoachWeeklyRecommendation(userId), null);
    } finally {
      await query('DELETE FROM coach_chat_history WHERE user_identifier=$1', [userId]);
      await query('DELETE FROM coach_weekly_recommendations WHERE user_identifier=$1', [userId]);
      await query('DELETE FROM users WHERE email=$1', [userId]);
    }
  },
);
