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
  assert.deepEqual(await call(alice, 'attendance_check($1,$2)', [id, code]), {
    error: 'Attendance has already been marked.',
  });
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

test('executives cannot join groups, staff snapshots are ordered, legacy sessions remain separate', async (t) => {
  const { db, as } = await homeworkBackend({
    beforeMigration: '20261213084736',
  });
  t.after(() => db.close());
  const call = async (user, fn, args = []) =>
    (await as(user, 'select ' + fn + ' as v', args))[0].v;
  const old = randomUUID(),
    id = randomUUID(),
    group = randomUUID();
  await db.query(
    "update platform_roles set role='super_admin' where user_id=$1",
    [admin],
  );
  const code = await call(admin, "attendance_open($1,null,'Legacy',5,2)", [
    old,
  ]);
  await call(alice, 'attendance_check($1,$2)', [old, code]);
  await call(admin, "attendance_control($1,'close')", [old]);
  const { readFile } = await import('node:fs/promises');
  await db.exec(
    await readFile(
      new URL(
        '../supabase/migrations/20261213084736_attendance_register.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  assert.equal(
    (await call(alice, 'attendance_panel($1)', [old])).personal,
    'Present',
  );
  await db.query(
    "update platform_roles set role='super_admin',office=case when user_id=$1 then 'president' else 'vice_president' end where user_id in ($1,$2)",
    [alice, bob],
  );
  await db.query(
    "insert into club_groups(id,name,state,teacher_id) values($1,'Unit','active',$2)",
    [group, admin],
  );
  await assert.rejects(
    db.query('insert into group_students(user_id,group_id) values($1,$2)', [
      alice,
      group,
    ]),
    /Hand over/,
  );
  await assert.rejects(
    db.query("update platform_roles set office='president' where user_id=$1", [
      admin,
    ]),
    /Hand over/,
  );
  await call(secondAdmin, "attendance_open($1,null,'Official',10,3)", [id]);
  const sheet = (versions = {}) =>
    call(
      bob,
      "attendance_register(null,'official',current_date-1,current_date+1,$1)",
      [JSON.stringify(versions)],
    );
  const data = await sheet();
  assert.equal(data.length, 1);
  assert.deepEqual(
    data[0].roster.map((r) => r.role),
    ['president', 'vice_president', 'teach'],
  );
  assert.equal((await sheet({ [id]: data[0].version }))[0].roster, null);
  await call(alice, "attendance_control($1,'close')", [id]);
  assert.equal((await sheet())[0].roster[0].status, 'Waiting');
  const submit = (rows) =>
    call(bob, "attendance_edit($1,$2,'',true)", [id, JSON.stringify(rows)]);
  const rows = data[0].roster.map((r) => ({ ...r, status: 'Present' }));
  await assert.rejects(submit(rows.slice(1)));
  await assert.rejects(
    submit([...rows.slice(0, 2), { ...rows[2], revision: 5 }]),
    /changed/,
  );
  assert.equal((await sheet())[0].roster[0].status, 'Waiting');
  await submit(rows);
  assert.equal((await sheet())[0].submitted, true);
  await assert.rejects(submit(rows));
});

test('a staff profile without a name or student ID can be included in roll call', async (t) => {
  const { db, as } = await homeworkBackend();
  t.after(() => db.close());
  await db.query(
    "update public.profiles set name_en=null,name_zh='中文姓名',display_name='',student_id=null where id=$1",
    [admin],
  );
  await db.query(
    "update public.platform_roles set role='super_admin' where user_id=$1",
    [admin],
  );
  const id = randomUUID();
  await as(admin, "select attendance_open($1,null,'Staff roll call',10,3)", [
    id,
  ]);
  const { rows } = await db.query(
    'select name_en,name_zh,student_id_snapshot,manual from attendance_private.records where session_id=$1 and student=$2',
    [id, admin],
  );
  assert.deepEqual(rows, [
    {
      name_en: '中文姓名',
      name_zh: '中文姓名',
      student_id_snapshot: null,
      manual: true,
    },
  ]);
});
