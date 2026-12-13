import test from 'node:test';
import assert from 'node:assert/strict';
import { homeworkBackend, alice } from './homework-backend.mjs';
test('self-service class changes are normalized and invalid values refused', async (t) => {
  const { db, as } = await homeworkBackend();
  t.after(() => db.close());
  const change = (value) =>
    as(
      alice,
      'update profiles set class_name=$1 where id=$2 returning class_name,school_year,class_stream,class_number',
      [value, alice],
    );
  assert.deepEqual(await change('高二文商6'), [
    {
      class_name: 'S2AC6',
      school_year: 'S2',
      class_stream: 'AC',
      class_number: 6,
    },
  ]);
  assert.equal((await change('初一3'))[0].class_name, 'J103');
  await assert.rejects(change('S1S5'), /valid class/);
});
