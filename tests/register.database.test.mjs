import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  homeworkBackend,
  admin,
  alice,
  bob,
  secondAdmin,
} from './homework-backend.mjs';
test('leader scope, staff submission, test isolation, snapshots and export gating', async (t) => {
  const { db, as } = await homeworkBackend();
  t.after(() => db.close());
  const gid = randomUUID(),
    id = randomUUID();
  const call = async (u, sql, args = []) =>
    (await as(u, 'select ' + sql + ' as v', args))[0].v;
  await db.query(
    "update platform_roles set role='super_admin' where user_id=$1",
    [admin],
  );
  await db.query(
    "insert into club_groups(id,name,state,teacher_id) values($1,'Group A','active',$2)",
    [gid, admin],
  );
  await db.query(
    'insert into group_students(user_id,group_id,leader) values($1,$2,true)',
    [alice, gid],
  );
  await as(alice, "update profiles set class_name='J103' where id=$1", [alice]);
  await assert.rejects(
    call(alice, "attendance_open($1,null,'Big',10,3)", [id]),
  );
  const code = await call(alice, "attendance_open_test($1,$2,'Trial',10,2)", [
    id,
    gid,
  ]);
  const panel = async (u) => call(u, 'attendance_panel($1)', [id]);
  assert.equal((await panel(secondAdmin)).code, code);
  await assert.rejects(panel(bob));
  await assert.rejects(call(admin, 'attendance_check($1,$2)', [id, code]));
  await as(alice, "update profiles set class_name='S2AC12' where id=$1", [
    alice,
  ]);
  const reg = (u, exp) =>
    call(
      u,
      "attendance_register($1,'test',current_date-1,current_date+1,'{}',$2)",
      [gid, exp ? [id] : null],
    );
  await assert.rejects(reg(bob, false));
  await assert.rejects(reg(alice, true));
  const [teacher, leader] = (await reg(alice, false))[0].roster;
  assert.equal(leader.school, 'J103');
  assert.equal(teacher.manual, true);
  const edit = (rows, submit = false, reason = '') =>
    call(alice, 'attendance_edit($1,$2,$3,$4)', [
      id,
      JSON.stringify(rows),
      reason,
      submit,
    ]);
  await edit([{ ...leader, status: 'Present' }]);
  await assert.rejects(edit([{ ...leader, status: 'Absent' }]), /changed/);
  await call(alice, "attendance_control($1,'close')", [id]);
  await assert.rejects(reg(admin, true));
  await assert.rejects(edit([{ ...teacher, status: 'Late' }], true));
  await edit([{ ...teacher, status: 'Absent' }], true);
  assert.equal((await reg(admin, true))[0].roster[0].status, 'Absent');
  await assert.rejects(
    edit([{ ...teacher, revision: 1, status: 'Present' }]),
    /reason/,
  );
  assert.equal((await call(alice, 'attendance_summary()')).total, 0);
  assert.equal((await call(alice, "v2_board('rewards',0)")).points, 0);
});
