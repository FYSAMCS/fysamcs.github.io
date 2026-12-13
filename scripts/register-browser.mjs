// Run against the local preview build only. Every attendance RPC uses the real migrations in PGlite.
import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { admin, homeworkBackend } from '../tests/homework-backend.mjs';
const root = resolve(process.env.REGISTER_BUILD ?? 'dist/pages'),
  output = 'dist/register';
await mkdir(output, { recursive: true });
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(root, '.' + path, extname(path) ? '' : 'index.html');
    if (!file.startsWith(root + sep)) throw Error();
    const body = await readFile(file);
    res.setHeader(
      'Content-Type',
      file.endsWith('.js')
        ? 'text/javascript'
        : file.endsWith('.css')
          ? 'text/css'
          : 'text/html',
    );
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
const { db, as } = await homeworkBackend();
const user = {
  id: admin,
  email: 'sa000001@foonyewsa.edu.my',
  email_confirmed_at: new Date().toISOString(),
  role: 'authenticated',
  aud: 'authenticated',
  app_metadata: {},
  user_metadata: {},
};
const exp = Math.floor(Date.now() / 1000) + 3600;
const token =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ sub: admin, exp })).toString('base64url') +
  '.local';
const session = {
  access_token: token,
  refresh_token: 'local',
  expires_at: exp,
  expires_in: 3600,
  user,
};
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  await db.query(
    "update platform_roles set role='super_admin' where user_id=$1",
    [admin],
  );
  await db.exec("update profiles set class_name='J103'");
  const rpc = async (fn, args = []) =>
    (await as(admin, 'select ' + fn + ' as v', args))[0].v;
  const trial = randomUUID();
  const code = await rpc("attendance_open_test($1,null,'Code recovery',10,3)", [
    trial,
  ]);
  for (let i = 0; i < 6; i++) {
    const id = randomUUID();
    await rpc('attendance_open($1,null,$2,30,3)', [
      id,
      [
        'Orientation',
        'Web workshop',
        'Club meeting',
        'Planning',
        'Lab practice',
        'Weekly meeting',
      ][i],
    ]);
    const panel = await rpc('attendance_panel($1)', [id]);
    await rpc('attendance_edit($1,$2,$3,true)', [
      id,
      JSON.stringify([{ ...panel.roster[0], status: 'Present' }]),
      '',
    ]);
    if (i < 5) await rpc("attendance_control($1,'close')", [id]);
  }
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket('**/*', () => {});
  await page.addInitScript((s) => {
    localStorage.setItem('sb-microhub-preview-auth-token', JSON.stringify(s));
  }, session);
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    if (url.hostname !== 'microhub-preview.supabase.co') return route.abort();
    const name = url.pathname.split('/').pop(),
      args = req.postData() ? req.postDataJSON() : {};
    const data = {
      user,
      platform_roles: { role: 'super_admin' },
      memberships: { status: 'active' },
      membership_applications: null,
      club_settings: { name: 'MicroHub' },
      profiles: {
        id: admin,
        student_id: '000001',
        name_en: 'Teacher',
        name_zh: '研教',
        class_name: 'J103',
        display_name: 'Teacher',
        status: 'active',
      },
    };
    let body = data[name] ?? [];
    if (name === 'attendance_scopes')
      body = await as(admin, 'select * from attendance_scopes()');
    if (name === 'attendance_list')
      body = await as(admin, 'select * from attendance_list()');
    if (name === 'attendance_summary') body = await rpc('attendance_summary()');
    if (name === 'attendance_register')
      body = await rpc('attendance_register($1,$2,$3,$4,$5,$6)', [
        args.p_group,
        args.p_type,
        args.p_from,
        args.p_until,
        JSON.stringify(args.p_versions ?? {}),
        args.p_export ?? null,
      ]);
    if (name === 'attendance_panel')
      body = await rpc('attendance_panel($1)', [args.p_id]);
    if (name === 'attendance_edit')
      body = await rpc('attendance_edit($1,$2,$3,$4)', [
        args.p_id,
        JSON.stringify(args.p_rows),
        args.p_reason ?? '',
        args.p_submit ?? false,
      ]);
    await route.fulfill({ json: body ?? null });
  });
  try {
    await page.goto(origin + '/attendance-session/?id=' + trial);
    await page.getByRole('heading', { name: code, exact: true }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: code, exact: true }).waitFor();
    const submit = page.getByRole('button', {
      name: 'Submit staff attendance',
      exact: true,
    });
    assert.equal(await submit.isDisabled(), true);
    await page.getByRole('radio', { name: 'Absent', exact: true }).click();
    await submit.click();
    await page
      .getByText('Staff attendance · Submitted', { exact: true })
      .waitFor();
    await page.goto(origin + '/attendance/?view=sheet');
    await page.locator('.register table').waitFor();
    const history = page.getByRole('radio', { name: 'Session history' });
    const sheet = page.getByRole('radio', { name: 'Spreadsheet' });
    const content = page.getByTestId('screen-content').filter({ has: history });
    await page.waitForTimeout(450);
    assert.match(
      await history.evaluate((el) => getComputedStyle(el).transitionProperty),
      /background-color/,
    );
    // Sample inside the page so navigation and Playwright round trips cannot
    // hide short-lived frames on busy runners.
    await content.evaluate((el) => {
      const start = performance.now();
      const sample = () => {
        if (
          el.getAnimations().length &&
          getComputedStyle(el).transform !== 'none'
        ) {
          el.dataset.motionObserved = 'true';
        } else if (performance.now() - start < 5000)
          requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await history.click();
    await page.waitForURL(/view=past/);
    await page
      .locator('[data-motion-observed="true"]')
      .waitFor({ timeout: 5000 });
    await content.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    assert.equal(
      await content.evaluate((el) => getComputedStyle(el).transform),
      'none',
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await sheet.click();
    await page.locator('.register.reduced table').waitFor();
    assert.equal(await content.evaluate((el) => el.getAnimations().length), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('.register:not(.reduced) table').waitFor();
    const capture = async (width, height, suffix = '') => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await page.screenshot({ path: output + '/' + width + suffix + '.png' });
    };
    for (const [w, h] of [
      [1366, 768],
      [1536, 864],
      [1920, 1080],
      [390, 844],
    ])
      await capture(w, h);
    await page.setViewportSize({ width: 1366, height: 768 });
    const cell = (x, y) => page.locator(`[data-x="${x}"][data-y="${y}"]`);
    await cell(0, 1).click();
    await cell(0, 2).click({ modifiers: ['Shift'] });
    await page.locator('aside').getByText('Present', { exact: true }).click();
    await page.getByText('Save changes (2)').click();
    await page.getByText('Changes saved').waitFor();
    await cell(1, 1).focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.locator('aside').getByText('Late', { exact: true }).click();
    await page.getByLabel('Reason for correction').fill('Browser test');
    await page.getByText('Save changes (1)').click();
    await page.getByText('Changes saved').waitFor();
    await page.getByText('Export full roster').click();
    const dl = page.waitForEvent('download');
    await page.getByText('Download XLSX (1)').click();
    await (await dl).saveAs(output + '/attendance.xlsx');
    await page.evaluate(() => {
      localStorage.setItem('microhub.language', 'zh');
      localStorage.setItem('microhub.appearance', 'dark');
      localStorage.setItem('microhub.motion', 'reduced');
    });
    await page.reload();
    await page.locator('.register.reduced table').waitFor();
    await capture(1366, 768, '-zh');
    await capture(390, 844, '-zh');
    assert.deepEqual(errors, []);
    console.log('Register browser passed');
  } catch (e) {
    console.log((await page.locator('body').innerText()).slice(0, 1200));
    throw e;
  }
} finally {
  await browser.close();
  server.close();
  await db.close();
}
