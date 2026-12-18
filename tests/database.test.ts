import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {query,getCoachChatHistory,saveCoachChatMessage} from '../lib/db';

test('database failures never become successful empty reads or writes', async t=>{
  t.mock.method(Pool.prototype,'query',async()=>{throw new Error('offline')});
  await assert.rejects(query('select 1'),/offline/);
  await assert.rejects(getCoachChatHistory({userId:'user@example.test'}),/offline/);
  await assert.rejects(saveCoachChatMessage({userId:'user@example.test',question:'hello',answer:'hi'}),/offline/);
});
