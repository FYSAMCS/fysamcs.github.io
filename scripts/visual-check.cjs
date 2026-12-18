/* Local browser verification only. Fixtures intercept an isolated preview host;
 * they are never imported by the app or sent to a real Supabase project. */
const { chromium } = require('playwright');
const { Buffer } = require('node:buffer');
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createFixture, clock, revision } = require('./ux-baseline-fixture.cjs');
const {
  clearFixtureSession,
  navigationBrowser,
} = require('./navigation-browser.cjs');
const { checkResource } = require('./ux-baseline-browser.cjs');
const { checkRollback } = require('./rollback-browser.cjs');
let root = path.resolve(
  process.env.VISUAL_EXPORT_DIR || '/tmp/microhub-ui-web',
);
const output = path.resolve(
  process.env.VISUAL_OUTPUT_DIR || 'docs/screenshots',
);
const pages = process.env.VISUAL_GITHUB_PAGES === '1';
const legacyProfile = process.env.VISUAL_LEGACY_PROFILE === '1';
const recordMotion = process.env.VISUAL_MOTION_RECORDING === '1';
const nameLabel = legacyProfile ? 'Full name' : 'English name';
const basePath = pages
  ? (process.env.VISUAL_PAGES_BASE_PATH ?? '/MicroHub')
  : '';
let origin;
fs.mkdirSync(output, { recursive: true });
const server = createServer((req, res) => {
  const url = new URL(req.url, origin);
  const pathname = decodeURIComponent(url.pathname);
  if (pages && pathname !== basePath && !pathname.startsWith(basePath + '/')) {
    res.writeHead(404).end();
    return;
  }
  const file = path.resolve(
    root,
    '.' + (pathname.slice(basePath.length) || '/'),
  );
  if (!file.startsWith(root + path.sep) && file !== root) {
    res.writeHead(403).end();
    return;
  }
  let target = file;
  if (pages && fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!pathname.endsWith('/')) {
      res.writeHead(301, { Location: url.pathname + '/' + url.search }).end();
      return;
    }
    target = path.join(file, 'index.html');
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    if (pages) res.statusCode = 404;
    target = path.join(root, pages ? '404.html' : 'index.html');
  }
  res.setHeader(
    'Content-Type',
    target.endsWith('.js')
      ? 'text/javascript'
      : target.endsWith('.html')
        ? 'text/html'
        : target.endsWith('.css')
          ? 'text/css'
          : 'application/octet-stream',
  );
  fs.createReadStream(target).pipe(res);
});
const user = {
  id: '00000000-0000-4000-8000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'sa000001@foonyewsa.edu.my',
  email_confirmed_at: '2026-11-16T00:00:00Z',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-11-16T00:00:00Z',
};
const profile = {
  id: user.id,
  display_name: 'Alex Tan',
  ...(process.env.VISUAL_LEGACY_PROFILE === '1'
    ? {}
    : { name_en: null, name_zh: null }),
  student_id: '000001',
  class_name: 'S2 Science',
  status: 'active',
};
const jwt = [
  'eyJhbGciOiJIUzI1NiJ9',
  Buffer.from(
    JSON.stringify({
      sub: user.id,
      exp: Math.floor(Date.parse(clock) / 1000) + 3600,
    }),
  ).toString('base64url'),
  'visual-fixture',
].join('.');
const session = {
  access_token: jwt,
  refresh_token: 'local-visual-fixture',
  token_type: 'bearer',
  expires_in: 3600,
  user,
};
const errors = [];
async function main() {
  const fixture = legacyProfile ? null : await createFixture();
  let browser;
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM_PATH === 'playwright'
          ? undefined
          : process.env.CHROMIUM_PATH || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    });
    let checks = 0;
    const evidence = {
      baseline: revision,
      chromium: browser.version(),
      playwright: require('playwright/package.json').version,
      clock,
      timezone: 'Asia/Kuala_Lumpur',
      basePath,
      roles: fixture?.roles,
      groupReach: fixture?.groupReach,
      resourceDetails: [],
      confirmationFocus: [],
    };
    for (const size of [
      { name: 'phone', width: 390, height: 844 },
      { name: 'small-phone', width: 320, height: 740 },
      { name: 'large-phone', width: 430, height: 740 },
      { name: 'tablet', width: 768, height: 900 },
      { name: 'ipad', width: 820, height: 900 },
      { name: 'small-desktop', width: 1024, height: 900 },
      { name: 'desktop', width: 1280, height: 900 },
      { name: 'wide', width: 1440, height: 900 },
      ...(process.env.VISUAL_SIZE?.split(',').includes('laptop')
        ? [{ name: 'laptop', width: 1366, height: 768 }]
        : []),
      { name: 'full-hd', width: 1920, height: 1080 },
    ]) {
      if (
        process.env.VISUAL_SIZE &&
        !process.env.VISUAL_SIZE.split(',').includes(size.name)
      )
        continue;
      for (const scheme of ['light', 'dark']) {
        if (process.env.VISUAL_SCHEME && scheme !== process.env.VISUAL_SCHEME)
          continue;
        const context = await browser.newContext({
          colorScheme: scheme,
          viewport: size,
          deviceScaleFactor: 1,
          timezoneId: evidence.timezone,
          serviceWorkers: 'block',
          ...(recordMotion
            ? {
                recordVideo: {
                  dir: output,
                  size: { width: size.width, height: size.height },
                },
              }
            : {}),
        });
        await context.route('**/*', (route) => {
          if (new URL(route.request().url()).origin === origin)
            return route.continue();
          return route.abort();
        });
        // Keep the fixture offline when an attendance page subscribes.
        await context.routeWebSocket('**/realtime/v1/websocket*', () => {});
        const page = await context.newPage();
        const recordingStart = performance.now();
        const recordMoment = (name) => {
          if (recordMotion)
            console.log(
              'Recording ' +
                name +
                ': ' +
                ((performance.now() - recordingStart) / 1000).toFixed(2),
            );
        };
        await page.clock.install({ time: new Date(clock) });
        const controls = {
          inside: true,
          failResource: false,
          homework: false,
          search: null,
        };
        let expectedResourceError = false;
        let expectedBoardError = false;
        const exerciseHome = async (withGroup = false) => {
          expectedBoardError = true;
          await require('./home-browser.cjs').checkHome(page, withGroup);
          assert.equal(expectedBoardError, false);
        };
        let expectedFavoriteError = false;
        page.on('pageerror', (e) => {
          errors.push(e.message);
          console.error('PAGE', e.message);
        });
        page.on('console', (msg) => {
          if (
            controls.rejectedRefreshes &&
            msg.location().url ===
              'https://microhub-preview.supabase.co/auth/v1/token?grant_type=refresh_token' &&
            msg.text().includes('status of 400')
          )
            return;
          if (
            controls.accounts &&
            controls.expiredLink &&
            msg.location().url ===
              'https://microhub-preview.supabase.co/auth/v1/verify' &&
            msg.text().includes('status of 403')
          )
            return;
          if (
            legacyProfile &&
            msg
              .location()
              .url.startsWith(
                'https://microhub-preview.supabase.co/rest/v1/rpc/hw_',
              ) &&
            msg.text().includes('status of 404')
          )
            return;
          if (
            expectedBoardError &&
            msg.location().url.endsWith('/rpc/v2_board') &&
            msg.text().includes('status of 503')
          ) {
            expectedBoardError = false;
            return;
          }
          if (
            expectedResourceError &&
            msg
              .location()
              .url.endsWith('/rpc/resource_library_with_favorites') &&
            msg.text().includes('status of 503')
          ) {
            expectedResourceError = false;
            return;
          }
          if (
            expectedFavoriteError &&
            msg.location().url.endsWith('/rpc/resource_set_favorite') &&
            msg.text().includes('status of 503')
          ) {
            expectedFavoriteError = false;
            return;
          }
          if (msg.type() === 'error') {
            errors.push(msg.text());
            console.error(msg.text());
          }
        });
        let profileReads = 0;
        let role = 'member';
        let approved = false;
        let largeRoster = null;
        let reviewedBatch = null;
        let signups = 0;
        let saves = 0;
        await context.route(
          'https://microhub-preview.supabase.co/**',
          async (route) => {
            const url = new URL(route.request().url());
            let body = [];
            if (legacyProfile && url.pathname.includes('/rpc/hw_')) {
              return route.fulfill({
                status: 404,
                json: {
                  code: 'PGRST202',
                  message: 'Could not find the function in the schema cache',
                },
              });
            }

            const name = url.pathname.split('/').at(-1);
            if (
              fixture &&
              ['resource_library', 'resource_library_with_favorites'].includes(
                name,
              )
            ) {
              if (controls.failResource) {
                controls.failResource = false;
                expectedResourceError = true;
                return route.fulfill({
                  status: 503,
                  json: { message: 'Baseline temporary resource failure' },
                });
              }
              body = await fixture.library(
                controls.inside,
                route.request().postDataJSON(),
              );
            } else if (fixture && name === 'resource_set_favorite') {
              if (controls.failFavorite) {
                controls.failFavorite = false;
                expectedFavoriteError = true;
                return route.fulfill({
                  status: 503,
                  json: { message: 'Temporary favorite failure' },
                });
              }
              body = await fixture.favorite(
                controls.inside,
                route.request().postDataJSON(),
              );
            } else if (fixture && name === 'resource_download') {
              body = await fixture.download(
                controls.inside,
                route.request().postDataJSON(),
              );
            } else if (
              controls.administration &&
              role === 'super_admin' &&
              [
                'club_admin_panel',
                'club_invite_issue',
                'club_invite_revoke',
                'group_workspace',
              ].includes(name)
            ) {
              body = await fixture.administration(
                name,
                route.request().postDataJSON() ?? {},
              );
            } else if (
              controls.teacher &&
              [
                'hw_save_assignment',
                'hw_detail',
                'hw_preview_count',
                'hw_schedule_info',
                'daily_publish',
                'daily_queue',
                'hw_review',
              ].includes(name)
            ) {
              body = await fixture.teacherRpc(
                name,
                route.request().postDataJSON() ?? {},
              );
            } else if (
              controls.attendanceRecovery &&
              [
                'attendance_scopes',
                'attendance_open',
                'attendance_panel',
                'attendance_rotate',
              ].includes(name)
            ) {
              body = await fixture.attendanceRecovery(
                name,
                route.request().postDataJSON() ?? {},
                role,
              );
            } else if (
              controls.community &&
              [
                'announcement_feed',
                'class_announcements',
                'class_events_feed',
                'attendance_list',
                'attendance_check',
                'v2_respond',
              ].includes(name)
            ) {
              body = await fixture.communityRead(
                name,
                route.request().postDataJSON() ?? {},
                controls.inside,
              );
            } else if (
              (controls.navigation || name === 'v2_board') &&
              !(controls.accounts && name === 'v2_board') &&
              ['attendance_panel', 'group_workspace', 'v2_board'].includes(name)
            ) {
              body = await fixture.navigationRead(
                name,
                route.request().postDataJSON() ?? {},
              );
            } else if (
              (controls.homework ||
                (controls.navigation && name === 'hw_detail')) &&
              [
                'hw_summary',
                'daily_list',
                'hw_detail',
                'hw_save_draft',
                'hw_submit',
              ].includes(name)
            ) {
              const args = route.request().postDataJSON();
              if (name === 'daily_list' && args.p_search && controls.search)
                controls.search.push(args.p_search);
              body = await fixture.homework(name, args);
            } else if (
              controls.accounts &&
              [
                'hw_inbox',
                'hw_preferences',
                'v2_submit_request',
                'v2_request_change',
                'v2_board',
              ].includes(name)
            ) {
              body = await fixture.accounts(
                name,
                route.request().postDataJSON() ?? {},
                role === 'super_admin',
              );
            } else if (url.pathname === '/auth/v1/token') {
              if (
                controls.expireSession &&
                url.searchParams.get('grant_type') === 'refresh_token'
              ) {
                controls.rejectedRefreshes =
                  (controls.rejectedRefreshes ?? 0) + 1;
                return route.fulfill({
                  status: 400,
                  json: {
                    code: 'refresh_token_not_found',
                    msg: 'Invalid Refresh Token',
                  },
                });
              }
              const email = route.request().postDataJSON()?.email;
              const account =
                controls.accounts && email === 'another@foonyewsa.edu.my'
                  ? {
                      ...user,
                      id: '00000000-0000-4000-8000-000000000099',
                      email,
                    }
                  : user;
              body = { ...session, user: account };
            } else if (
              controls.accounts &&
              url.pathname === '/auth/v1/verify'
            ) {
              const { type, token_hash } = route.request().postDataJSON();
              assert.equal(type, 'recovery');
              if (token_hash === 'expired_link_fixture_0001') {
                controls.expiredLink = true;
                return route.fulfill({
                  status: 403,
                  json: { error_code: 'otp_expired', message: 'Expired' },
                });
              }
              assert.equal(token_hash, 'valid_link_fixture_000001');
              body = session;
            } else if (url.pathname === '/auth/v1/logout') {
              if (url.searchParams.get('scope') === 'global')
                controls.recoverySignedOut = true;
              else controls.localSignedOut = true;
              body = {};
            } else if (url.pathname === '/auth/v1/signup') {
              signups++;
              body = { user, session: null };
            } else if (url.pathname === '/auth/v1/user') {
              if (controls.accounts && route.request().method() === 'PUT')
                controls.passwordChanged = true;
              body = user;
            } else if (url.pathname.endsWith('rpc/hw_summary'))
              body = { todo: 0, next: null, submitted: null, pending: null };
            else if (url.pathname.endsWith('/rpc/announcement_feed'))
              body = { items: [], groups: [], can_publish_club: false };
            else if (url.pathname.endsWith('/rpc/hw_inbox'))
              body = {
                items: [],
                preferences: { due: true, feedback: true, grading: true },
              };
            else if (
              url.pathname.endsWith('/rpc/club_member_positions_bilingual') &&
              !legacyProfile
            ) {
              body = [
                {
                  member_id: user.id,
                  position_id: 'founder',
                  title: 'Founder',
                  title_zh: '创办人',
                },
                {
                  member_id: user.id,
                  position_id: 'secretary',
                  title: 'Secretary',
                  title_zh: '秘书',
                },
                {
                  member_id: user.id,
                  position_id: 'beta-tester',
                  title: 'Beta Tester',
                  title_zh: 'Beta 测试人员',
                },
              ];
            } else if (name === 'review_memberships') {
              reviewedBatch = route.request().postDataJSON();
              largeRoster = largeRoster.filter(
                (row) => !reviewedBatch.p_ids.includes(row.id),
              );
              body = null;
            } else if (url.pathname.includes('rpc/review_membership')) {
              approved = true;
              body = null;
            } else if (url.pathname.endsWith('/profiles')) {
              if (
                url.searchParams.has('id') &&
                route.request().method() === 'GET'
              )
                profileReads++;
              if (route.request().method() === 'PATCH') {
                const update = route.request().postDataJSON();
                assert.equal(update.class_name, 'S2S3');
                assert.equal(Object.hasOwn(update, 'name_zh'), !legacyProfile);
                assert.equal(Object.hasOwn(update, 'name_en'), !legacyProfile);
                saves++;
                body = { id: user.id };
              } else
                body = url.searchParams.has('id')
                  ? controls.accounts &&
                    url.searchParams.get('id') ===
                      'eq.00000000-0000-4000-8000-000000000099'
                    ? {
                        ...profile,
                        id: '00000000-0000-4000-8000-000000000099',
                        display_name: 'Second account',
                      }
                    : profile
                  : [{ ...profile, platform_roles: { role: 'member' } }];
            } else if (url.pathname.endsWith('/platform_roles'))
              body = { role };
            else if (url.pathname.endsWith('/memberships'))
              body = controls.pendingMembership ? null : { status: 'active' };
            else if (url.pathname.endsWith('/club_settings'))
              body = { name: 'Campus Coding Club' };
            else if (url.pathname.endsWith('/membership_applications')) {
              if (largeRoster && !url.searchParams.has('user_id')) {
                const offset = Number(url.searchParams.get('offset') ?? 0);
                const limit = Number(url.searchParams.get('limit'));
                assert.equal(
                  limit,
                  21,
                  'request at most one page and its lookahead',
                );
                body = largeRoster.slice(offset, offset + limit);
              } else
                body = url.searchParams.has('user_id')
                  ? {
                      status: controls.pendingMembership
                        ? 'pending'
                        : 'approved',
                    }
                  : approved
                    ? []
                    : [
                        {
                          id: '00000000-0000-4000-8000-000000000002',
                          created_at: '2026-11-16T00:00:00Z',
                          profiles: {
                            display_name: 'Jamie Lee',
                            name_en: 'Jamie Lee',
                            name_zh: '欧阳陈林张黄长姓名测试学生',
                            student_id: '000002',
                            class_name: 'S1 Science',
                          },
                        },
                      ];
            }
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify(body),
            });
          },
        );
        const click = (name) =>
          page.getByRole('button', { name, exact: true }).click();
        const tool = (name) =>
          page
            .getByTestId('screen-content')
            .filter({
              has: page.getByRole('heading', {
                name: 'All Tools',
                exact: true,
              }),
            })
            .getByRole('link', { name, exact: true });
        const settle = () =>
          page.waitForFunction(() => {
            const surfaces = Array.from(
              document.querySelectorAll(
                '[data-testid="screen-content"], [data-testid="motion-card"]',
              ),
            ).filter((el) => el.getClientRects().length);
            return (
              surfaces.length > 0 &&
              surfaces.every((el) => getComputedStyle(el).opacity === '1')
            );
          });
        const snapshot = async (name) => {
          await settle();
          await page.screenshot({
            path: path.join(output, `${size.name}-${scheme}-${name}.png`),
            fullPage: true,
          });
          assert(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            `horizontal overflow: ${size.name}/${name}`,
          );
          assert(
            await page.evaluate(() =>
              Array.from(document.querySelectorAll('[role="tab"] *'))
                .filter(
                  (el) =>
                    el instanceof HTMLElement &&
                    el.childElementCount === 0 &&
                    el.textContent.trim(),
                )
                .every((el) => el.scrollWidth <= el.clientWidth),
            ),
            `truncated navigation: ${size.name}/${name}`,
          );
          checks++;
        };
        const navigation =
          pages && fixture && size.name === 'phone' && scheme === 'light'
            ? navigationBrowser({ page, origin, basePath, email: user.email })
            : null;
        if (navigation)
          evidence.navigation = { guest: await navigation.guest() };
        if (pages) {
          const recover = await page.goto(origin + basePath + '/recover');
          assert.equal(recover.status(), 200, 'recovery deep link resolves');
          await page
            .getByRole('heading', { name: 'Reset your password' })
            .waitFor();
          const members = await page.goto(origin + basePath + '/members');
          assert.equal(members.status(), 200, 'protected deep link resolves');
          await page.waitForURL(
            (url) =>
              url.pathname === basePath + '/sign-in' &&
              url.searchParams.get('next') === 'members',
          );
        }
        const home = await page.goto(origin + basePath + '/');
        assert.equal(home.status(), 200, 'home document resolves');
        await page
          .getByRole('button', { name: 'Sign in', exact: true })
          .waitFor();
        await settle();
        await click('切换至简体中文');
        await page.getByRole('heading', { name: '登录 MicroHub' }).waitFor();
        await page.waitForFunction(
          () => localStorage.getItem('microhub.language') === 'zh',
        );
        await page.reload();
        await page.getByRole('button', { name: '登录', exact: true }).waitFor();
        assert.equal(
          await page.locator('html').getAttribute('lang'),
          'zh-Hans',
        );
        await click('Switch to English');
        await page
          .getByRole('button', { name: 'Sign in', exact: true })
          .waitFor();
        const themeChoice = page.getByRole('combobox', { name: 'Appearance' });
        await themeChoice.focus();
        await page.keyboard.press('ArrowDown');
        assert.equal(await themeChoice.inputValue(), 'light');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Escape');
        assert(
          await themeChoice.evaluate((el) => el === document.activeElement),
        );
        await page.waitForFunction(
          () => localStorage.getItem('microhub.appearance') === 'dark',
        );
        const reload = await page.reload();
        assert.equal(
          reload.status(),
          200,
          'refresh resolves the current route',
        );
        if (pages)
          assert(new URL(page.url()).pathname.startsWith(basePath + '/'));
        await page.waitForFunction(
          () =>
            document.querySelector('select[aria-label="Appearance"]')?.value ===
            'dark',
        );
        await themeChoice.selectOption('system');
        assert.equal(await themeChoice.inputValue(), 'system');
        await settle();
        if (size.name === 'phone' || size.name === 'desktop')
          await require('./entry-browser.cjs').checkEntry(page);
        const emailInput = page
          .getByLabel('School email', { exact: true })
          .filter({ visible: true });
        const passwordInput = page
          .getByLabel('Password', { exact: true })
          .filter({ visible: true });
        const fieldBackground = () =>
          emailInput.evaluate((el) => getComputedStyle(el).backgroundColor);
        const settleField = () =>
          emailInput.evaluate((el) =>
            Promise.all(
              el.getAnimations().map((animation) => animation.finished),
            ),
          );
        await settleField();
        const originalBackground = await fieldBackground();
        await page.emulateMedia({
          colorScheme: scheme === 'light' ? 'dark' : 'light',
        });
        await page.waitForFunction(
          ({ el, original }) =>
            getComputedStyle(el).backgroundColor !== original,
          {
            el: await emailInput.elementHandle(),
            original: originalBackground,
          },
        );
        await settleField();
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForFunction(
          ({ el, original }) =>
            getComputedStyle(el).backgroundColor === original,
          {
            el: await emailInput.elementHandle(),
            original: originalBackground,
          },
        );
        await emailInput.press('Enter');
        assert(
          await passwordInput.evaluate((el) => el === document.activeElement),
          'email Next focuses password',
        );
        await passwordInput.fill('Example123');
        await page.setViewportSize({
          width: size.width < 1024 ? 1280 : 390,
          height: size.height,
        });
        await settle();
        assert.equal(
          await passwordInput.inputValue(),
          'Example123',
          'auth draft survives breakpoint change',
        );
        await page.setViewportSize(size);
        await settle();
        const eye = page.getByRole('button', {
          name: 'Show password',
          exact: true,
        });
        // The web viewport resizes before React Native commits the new breakpoint.
        // Check both rectangles in the same frame after that responsive layout lands.
        await page.waitForFunction(
          ({ toggle, field }) => {
            const eye = toggle.getBoundingClientRect(),
              input = field.getBoundingClientRect();
            return (
              eye.width >= 44 &&
              eye.height >= 44 &&
              eye.left >= input.left &&
              eye.right <= input.right + 1 &&
              eye.top >= input.top &&
              eye.bottom <= input.bottom + 1
            );
          },
          {
            toggle: await eye.elementHandle(),
            field: await passwordInput.elementHandle(),
          },
        );
        const holdEye = async (reduced) => {
          await page.emulateMedia({
            reducedMotion: reduced ? 'reduce' : 'no-preference',
          });
          await settle();
          await eye.scrollIntoViewIfNeeded();
          const eyeBox = await eye.boundingBox();
          await page.mouse.move(
            eyeBox.x + eyeBox.width / 2,
            eyeBox.y + eyeBox.height / 2,
          );
          await page.mouse.down();
          if (reduced) {
            // Sample the whole press interval; a single first-frame check could miss motion.
            const stable = await eye.evaluate(async (el) => {
              const start = performance.now();
              while (performance.now() - start < 180) {
                await new Promise(requestAnimationFrame);
                if (
                  Math.abs(
                    new DOMMatrixReadOnly(getComputedStyle(el).transform).a - 1,
                  ) > 0.001
                )
                  return false;
              }
              return true;
            });
            assert(stable, 'reduced motion disables press scaling');
          } else {
            await page.waitForFunction(
              (el) =>
                Math.abs(
                  new DOMMatrixReadOnly(getComputedStyle(el).transform).a -
                    0.985,
                ) < 0.001,
              await eye.elementHandle(),
            );
          }
          await page.mouse.up();
          await page.waitForFunction(
            (el) => el.type === 'text',
            await passwordInput.elementHandle(),
          );
          assert.equal(await passwordInput.evaluate((el) => el.type), 'text');
          assert.equal(await passwordInput.inputValue(), 'Example123');
          await click('Hide password');
          await page.waitForFunction(
            (el) => el.type === 'password',
            await passwordInput.elementHandle(),
          );
          assert.equal(
            await passwordInput.evaluate((el) => el.type),
            'password',
          );
        };
        await holdEye(false);
        await holdEye(true);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await passwordInput.fill('');
        await passwordInput.blur();
        await page.mouse.move(0, 0);
        await snapshot('sign-in');
        await page
          .getByRole('link', { name: 'Create a school account' })
          .click();
        await page.getByText('Join your club', { exact: true }).waitFor();
        await page
          .getByLabel('School email', { exact: true })
          .filter({ visible: true })
          .fill(user.email);
        await page
          .getByLabel('Password', { exact: true })
          .filter({ visible: true })
          .fill('short');
        await click('Create account');
        await page.getByRole('alert').waitFor();
        assert.equal(signups, 0);
        await snapshot('registration-error');
        await page
          .getByLabel('Password', { exact: true })
          .filter({ visible: true })
          .fill('Example123');
        await page
          .getByLabel('Password', { exact: true })
          .filter({ visible: true })
          .press('Enter');
        await page
          .getByLabel('Verification code', { exact: true })
          .filter({ visible: true })
          .waitFor();
        assert.equal(signups, 1);
        const code = page
          .getByLabel('Verification code', { exact: true })
          .filter({ visible: true });
        await code.fill('123 456');
        assert.equal(
          await code.inputValue(),
          '123456',
          'pasted verification code normalized',
        );
        await code.fill('');
        await code.blur();
        await snapshot('verification');
        await click('Back to sign in');
        const signInFixture = async () => {
          await page
            .getByLabel('School email', { exact: true })
            .filter({ visible: true })
            .fill(user.email);
          await page
            .getByLabel('Password', { exact: true })
            .filter({ visible: true })
            .fill('Example123');
          await click('Sign in');
          await page.getByText('Today', { exact: true }).waitFor();
        };
        await signInFixture();
        await page
          .getByRole('button', { name: 'Meet the members', exact: true })
          .waitFor();
        if (!legacyProfile && ['desktop', 'full-hd'].includes(size.name)) {
          await page
            .getByTestId('screen-content')
            .getByTestId('founder-position')
            .first()
            .waitFor();
          await page
            .getByTestId('screen-content')
            .getByTestId('beta-tester-position')
            .first()
            .getByText('Beta Tester', { exact: true })
            .waitFor();
        }
        await snapshot('home');
        if (
          size.name === 'desktop' &&
          scheme === 'light' &&
          fixture &&
          !process.env.VISUAL_ROLLBACK
        )
          await exerciseHome();
        assert.equal(
          await page
            .getByRole('button', { name: 'Credits', exact: true })
            .count(),
          0,
        );
        const shellId =
          size.width >= 1024
            ? 'desktop-sidebar'
            : size.width >= 640
              ? 'tablet-rail'
              : 'phone-navigation';
        const primary = page.getByTestId(shellId);
        const compact = size.width < 360;
        const openCompact = async () => {
          if (compact) await primary.getByRole('button').click();
        };
        await openCompact();
        const navLinks = compact
          ? page.getByRole('link', { name: /^Go to / })
          : primary.getByRole('link');
        assert.deepEqual(
          await navLinks.evaluateAll((items) =>
            items.map((item) => item.getAttribute('aria-label')),
          ),
          [
            ...(size.width >= 1024
              ? [
                  'Go to Home',
                  'Go to Resources',
                  'Go to Attendance',
                  'Go to My group',
                  'Go to All Tools',
                  'Go to Announcements',
                  'Go to Calendar',
                  'Go to Community',
                ]
              : [
                  'Go to Home',
                  'Go to Resources',
                  'Go to Attendance',
                  'Go to My group',
                  'Go to All Tools',
                ]),
          ],
        );
        assert.equal(
          await page
            .getByRole('link', { name: 'Go to Home', exact: true })
            .getAttribute('aria-current'),
          'page',
        );
        if (compact) await click('Close menu');
        if (size.name === 'phone' && scheme === 'light') {
          await page.getByRole('link', { name: 'Skip to content' }).focus();
          await page.keyboard.press('Enter');
          await page.waitForFunction(
            () => document.activeElement?.id === 'workspace-main',
          );
        }
        if (size.name === 'desktop') {
          const width = async () =>
            Math.round((await primary.boundingBox()).width);
          assert.equal(await width(), 208);
          await click('Collapse navigation');
          await primary.evaluate((el) =>
            Promise.all(
              el.getAnimations().map((animation) => animation.finished),
            ),
          );
          assert.equal(await width(), 64);
          await click('Expand navigation');
          await primary.evaluate((el) =>
            Promise.all(
              el.getAnimations().map((animation) => animation.finished),
            ),
          );
          assert.equal(await width(), 208);
        }
        if (['desktop', 'laptop', 'full-hd'].includes(size.name)) {
          const appearance = page.getByRole('combobox', {
            name: 'Appearance',
          });
          await appearance.focus();
          await appearance.press('End');
          assert.equal(await appearance.inputValue(), 'dark');
          await appearance.press('Alt+ArrowDown');
          await appearance.press('Escape');
          assert.ok(
            await appearance.evaluate((el) => el === document.activeElement),
          );
          await appearance.selectOption('system');
          await primary
            .getByRole('link', { name: 'Go to Resources', exact: true })
            .click();
          await page
            .getByRole('heading', { name: 'Learning resources', exact: true })
            .waitFor();
          await page
            .getByRole('textbox', { name: 'Search learning resources' })
            .waitFor();
          await snapshot('learning-navigation');
          await page.goBack();
          await page
            .getByRole('heading', {
              name: 'Today',
              exact: true,
            })
            .waitFor();
        }

        assert.equal(
          await page
            .getByRole('button', {
              name: 'Review membership applications',
              exact: true,
            })
            .count(),
          0,
        );
        await click('Account menu');
        await click('My profile');
        await page
          .getByLabel(nameLabel, { exact: true })
          .filter({ visible: true })
          .fill('Alex Tan');
        const nameField = page
          .getByLabel(nameLabel, { exact: true })
          .filter({ visible: true });
        await nameField.fill('Alex Draft');
        await page
          .getByRole('button', { name: '切换至简体中文', exact: true })
          .filter({ visible: true })
          .click();
        assert.equal(
          await page
            .getByLabel(legacyProfile ? '全名' : '英文姓名', { exact: true })
            .filter({ visible: true })
            .inputValue(),
          'Alex Draft',
        );
        await page
          .getByRole('button', { name: 'Switch to English', exact: true })
          .filter({ visible: true })
          .click();
        await page.setViewportSize({
          width: size.width < 1024 ? 1280 : 390,
          height: size.height,
        });
        await settle();
        assert.equal(
          await nameField.inputValue(),
          'Alex Draft',
          'profile draft survives breakpoint change',
        );
        await page.setViewportSize({ width: 820, height: size.height });
        await page.getByTestId('tablet-rail').waitFor();
        assert.equal(
          await nameField.inputValue(),
          'Alex Draft',
          'profile draft survives tablet rail',
        );
        await page.setViewportSize(size);
        await settle();
        assert.equal(
          await nameField.inputValue(),
          'Alex Draft',
          'profile draft survives return to original width',
        );
        await nameField.fill('Alex Tan');
        if (!legacyProfile) {
          await page
            .getByLabel('Chinese name', { exact: true })
            .filter({ visible: true })
            .fill('陈俊杰');
        }
        for (const choice of ['S2', 'Science', 'S3']) {
          const group =
            choice === 'S2'
              ? 'Year'
              : choice === 'Science'
                ? 'Stream'
                : 'Class';
          await page
            .getByRole('radiogroup', { name: group, exact: true })
            .filter({ visible: true })
            .getByRole('radio', { name: choice, exact: true })
            .click();
        }
        await click('Save profile');
        await page.getByText('Profile saved.', { exact: true }).waitFor();
        assert.equal(saves, 1);
        if (!legacyProfile && ['desktop', 'full-hd'].includes(size.name)) {
          const profileScreen = page.getByTestId('screen-content').filter({
            has: page.getByRole('heading', { name: 'Alex Tan', exact: true }),
          });
          await profileScreen.getByTestId('founder-position').waitFor();
          await profileScreen.getByTestId('beta-tester-position').waitFor();
        }
        await snapshot('profile');
        await click('Back to home');
        const checkFounder =
          !legacyProfile && ['desktop', 'full-hd'].includes(size.name);
        await click('Meet the members');
        await page
          .getByRole('heading', { name: 'Alex Tan', exact: true })
          .waitFor();
        if (checkFounder) {
          const directory = page.getByTestId('screen-content').filter({
            has: page.getByRole('heading', {
              name: /^(Member directory|成员名册)$/,
            }),
          });
          const founder = directory.getByTestId('founder-position');
          await founder.waitFor();
          const betaTester = directory.getByTestId('beta-tester-position');
          await betaTester.getByText('Beta Tester', { exact: true }).waitFor();
          assert.equal(
            await betaTester.evaluate(
              (element) => element.getAnimations({ subtree: true }).length,
            ),
            0,
          );
          assert.equal(
            await betaTester.locator('svg linearGradient').count(),
            1,
          );
          const slice = await founder
            .locator('.founder-badge__slice--top')
            .elementHandle();
          const waitForFounderGlitch = (after) =>
            page
              .waitForFunction(
                ({ element, after }) => {
                  const animation = element.getAnimations()[0];
                  const iteration =
                    animation?.effect?.getComputedTiming().currentIteration;
                  const style = getComputedStyle(element);
                  if (
                    iteration == null ||
                    iteration <= after ||
                    Number(style.opacity) === 0
                  )
                    return false;
                  return {
                    iteration,
                    offset: new DOMMatrix(style.transform).m41,
                  };
                },
                { element: slice, after },
                { timeout: 6800 },
              )
              .then((result) => result.jsonValue());
          assert.equal(
            await slice.evaluate(
              (el) => getComputedStyle(el).animationDuration,
            ),
            '3s',
          );
          const first = await waitForFounderGlitch(-1);
          assert.ok(Math.abs(first.offset) >= 2);
          const label = founder.locator('.founder-badge__label');
          assert.equal(await label.textContent(), 'Founder');
          await page.getByText('Secretary', { exact: true }).waitFor();
          assert.equal(await founder.count(), 1);
          const appearance = await founder.evaluate((el) => {
            const style = getComputedStyle(el);
            return {
              background: style.backgroundImage,
              height: el.getBoundingClientRect().height,
            };
          });
          assert.match(appearance.background, /repeating-linear-gradient/);
          assert.ok(appearance.height >= 24 && appearance.height <= 26);
          await page.waitForFunction(
            (el) => getComputedStyle(el).opacity === '0',
            slice,
          );
          const next = await waitForFounderGlitch(first.iteration);
          assert.equal(next.iteration, first.iteration + 1);
          assert.ok(Math.abs(next.offset) >= 2);

          await page.emulateMedia({ reducedMotion: 'reduce' });
          await founder
            .locator('.founder-badge__glitch')
            .waitFor({ state: 'hidden' });
          assert.equal(
            await founder.evaluate(
              (el) => getComputedStyle(el).backgroundImage,
            ),
            appearance.background,
          );
          await click('切换至简体中文');
          await founder
            .locator('.founder-badge__label')
            .filter({ hasText: /^创办人$/ })
            .waitFor();
          await betaTester
            .getByText('Beta 测试人员', { exact: true })
            .waitFor();
          await snapshot('founder-zh');
          await click('Switch to English');
          await founder
            .locator('.founder-badge__label')
            .filter({ hasText: /^Founder$/ })
            .waitFor();
          await page.emulateMedia({ reducedMotion: 'no-preference' });
        }
        await snapshot('members');
        await click('Back');
        await page.getByText('Upcoming agenda', { exact: true }).waitFor();
        assert.equal(
          await page
            .getByRole('link', { name: 'Assignment workspace', exact: true })
            .count(),
          0,
        );
        assert.equal(
          await page
            .getByRole('button', { name: 'Notifications', exact: true })
            .count(),
          0,
        );
        if (pages) {
          for (const route of [
            'homework',
            'submissions',
            'assignment',
            'assignment-editor',
            'notifications',
          ]) {
            const url = origin + basePath + '/' + route + '/?id=legacy';
            const response = await page.request.get(url);
            assert.equal(response.status(), 200);
            await page.goto('about:blank');
            await page.goto(url, { waitUntil: 'commit' });
            const destination = route === 'notifications' ? '/' : '/resources';
            await page.waitForURL(
              (url) =>
                url.pathname.replace(/\/$/, '') ===
                  (basePath + destination).replace(/\/$/, '') && !url.search,
            );
          }
          await page.goto(origin + basePath + '/');
          await page.getByText('Upcoming agenda', { exact: true }).waitFor();
        }
        if (size.width >= 1280) {
          await page.goto(origin + basePath + '/events/?day=2026-02-31');
          await page
            .getByText('Enter a valid date.', { exact: true })
            .waitFor();
          await click('Clear date');
          await page.waitForURL((url) => !url.searchParams.has('day'));
          await page.getByLabel('Event date (MYT)').fill('2028-02-29');
          await page.waitForURL(
            (url) => url.searchParams.get('day') === '2028-02-29',
          );
          await page.goto(origin + basePath + '/');
          await page.getByText('Upcoming agenda', { exact: true }).waitFor();
        }
        const screenWithHeading = (title) =>
          page.getByTestId('screen-content').filter({
            has: page.getByRole('heading', { name: title, exact: true }),
          });
        const waitForPath = (pathname) =>
          page.waitForURL(
            (url) => url.pathname.replace(/\/$/, '') === basePath + pathname,
          );
        const homeScreen = screenWithHeading('Today');
        for (const [button, pathname, title, content] of [
          ['Attendance', '/attendance', 'Attendance', 'Open now'],
          [
            'Club announcements',
            '/announcements',
            'Announcements',
            'No announcements on this page.',
          ],
          ['Club events', '/events', 'Club events'],
          ['Your club calendar', '/calendar', 'Calendar'],
        ]) {
          await homeScreen
            .getByRole('link', { name: button, exact: true })
            .click();
          await waitForPath(pathname);
          const destination = screenWithHeading(title);
          await destination.waitFor({ state: 'visible' });
          if (content) {
            await destination
              .getByText(content, { exact: true })
              .filter({ visible: true })
              .first()
              .waitFor();
          }
          await snapshot(button.toLowerCase().replaceAll(' ', '-'));
          await destination
            .getByRole('button', {
              name: pathname === '/attendance' ? 'Back to home' : 'Back',
              exact: true,
            })
            .click();
          await waitForPath('');
          await homeScreen.waitFor({ state: 'visible' });
          await settle();
        }
        const openTools = async () => {
          await click('Account menu');
          await click('All Tools');
        };
        recordMoment('account menu and tools');
        await openTools();
        await tool('Settings').waitFor();
        assert.equal(await tool('Administration').count(), 0);
        if (size.width >= 1280) {
          await tool('Session history').click();
          await page.waitForURL(
            (url) => url.searchParams.get('view') === 'past',
          );
          await page.goBack();
          await tool('Open now').click();
          await page.waitForURL(
            (url) => url.searchParams.get('view') === 'now',
          );
          await page.goBack();
        }
        await snapshot('more');
        await tool('Settings').click();
        await page
          .getByText('Appearance & language', { exact: true })
          .waitFor();
        await snapshot('settings');
        if (size.name === 'desktop' && scheme === 'dark' && !legacyProfile) {
          const reducedChoice = page.getByRole('radio', {
            name: 'Reduce motion',
            exact: true,
          });
          await reducedChoice.click();
          await page.waitForFunction(
            () => localStorage.getItem('microhub.motion') === 'reduced',
          );
          await page.reload();
          await page
            .getByRole('radio', {
              name: 'Reduce motion',
              exact: true,
              checked: true,
            })
            .waitFor();
          await click('Credits');
          await page.getByTestId('credit-roll').waitFor();
          assert.equal(
            await page
              .getByRole('button', { name: 'Pause credits', exact: true })
              .count(),
            0,
          );
          await click('Close credits');
          await page
            .getByRole('radio', { name: 'Follow system', exact: true })
            .click();
          await page.waitForFunction(
            () => localStorage.getItem('microhub.motion') === 'system',
          );
        }
        if (
          !legacyProfile &&
          ((size.name === 'phone' && scheme === 'light') ||
            (size.name === 'desktop' && scheme === 'dark'))
        ) {
          const moved = page.waitForFunction(() => {
            const row = document.querySelector(
              '[data-testid="founder-credit"]',
            );
            if (!row) return false;
            const transform = getComputedStyle(row).transform;
            return (
              transform !== 'none' &&
              Math.abs(new DOMMatrix(transform).m41) > 0.5
            );
          });
          await click('Credits');
          await moved;
          const roll = page.getByTestId('credit-roll');
          assert.equal(
            await roll
              .getByText('张之腾 Cheong Zhi Teng', { exact: true })
              .count(),
            25,
          );
          assert.equal(
            await roll.getByText('Founder', { exact: true }).count(),
            1,
          );
          assert.equal(
            await roll.getByText('Directed by', { exact: true }).count(),
            0,
          );
          assert.equal(
            await roll.getByText('Documentation', { exact: true }).count(),
            1,
          );
          await page.waitForFunction(
            () =>
              document.querySelector('[data-testid="credit-roll"]')?.scrollTop >
              15,
          );
          await click('Pause credits');
          const paused = await roll.evaluate((el) => el.scrollTop);
          await page.waitForTimeout(250);
          assert.ok(
            Math.abs(paused - (await roll.evaluate((el) => el.scrollTop))) <= 2,
          );
          await click('Play credits');
          await page.waitForFunction(
            (previous) =>
              document.querySelector('[data-testid="credit-roll"]')?.scrollTop >
              previous + 8,
            paused,
          );
          await click('Replay credits');
          assert.ok((await roll.evaluate((el) => el.scrollTop)) < 30);
          await click('Close credits');
          await roll.waitFor({ state: 'hidden' });
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await click('Credits');
          await roll.waitFor();
          assert.equal(
            await page
              .getByRole('button', { name: 'Pause credits', exact: true })
              .count(),
            0,
          );
          await page.waitForTimeout(250);
          assert.equal(await roll.evaluate((el) => el.scrollTop), 0);
          assert.equal(
            await roll
              .getByTestId('founder-credit')
              .evaluate((el) => getComputedStyle(el).transform),
            'none',
          );
          await click('Close credits');
          await page.emulateMedia({ reducedMotion: 'no-preference' });
        }
        await click('Back to All Tools');
        await tool('Resources').click();
        await page.waitForURL((url) => url.pathname.endsWith('/resources'));
        if (fixture) {
          await openCompact();
          await page
            .getByRole('link', {
              name: 'Go to Resources',
              exact: true,
            })
            .and(page.locator('[aria-current="page"]'))
            .waitFor();
          if (compact) await click('Close menu');
          const measure = size.name === 'phone' && scheme === 'light';
          const detail = await checkResource({
            page,
            click,
            snapshot,
            controls,
            measureFailures: measure,
            seedFavoritePages:
              size.name === 'desktop' && scheme === 'dark'
                ? fixture.seedFavoritePages
                : undefined,
            identityReads: () => profileReads,
            goHome: async () => {
              await openCompact();
              await page
                .getByRole('link', { name: 'Go to Home', exact: true })
                .click();
            },
          });
          evidence.resourceDetails.push({
            width: size.width,
            scheme,
            ...detail,
          });
        } else {
          await page
            .getByText('Room for your next big idea', { exact: true })
            .waitFor();
          await snapshot('resources');
          await click('Back to home');
        }
        if (navigation) {
          evidence.navigation.persistedSession =
            await navigation.persistedSession(controls);
          await navigation.member();
        }
        // Role variation is restricted to this browser's intercepted HTTP fixture.
        role = 'admin';
        await clearFixtureSession(page);
        await page.goto(origin + basePath + '/');
        await signInFixture();
        if (size.width >= 1024) {
          await primary
            .getByRole('link', {
              name: 'Go to Review membership applications',
              exact: true,
            })
            .click();
          assert.equal(
            await primary
              .getByRole('link', { name: 'Go to Management', exact: true })
              .count(),
            0,
          );
          assert.equal(
            await primary
              .getByRole('link', {
                name: 'Go to Club administration',
                exact: true,
              })
              .count(),
            0,
          );
        } else {
          await openTools();
          if (!compact)
            await page
              .getByRole('link', { name: 'Go to All Tools', exact: true })
              .waitFor();
          await tool('Administration').click();
        }
        await page.getByText('Jamie Lee', { exact: true }).waitFor();
        if (size.width >= 1280) {
          for (const [expand, approve, decline, collapse] of [
            [
              'View application details',
              'Approve membership',
              'Decline application',
              'Hide application details',
            ],
            ['查看申请详情', '批准入会', '拒绝申请', '收起申请详情'],
          ]) {
            const chinese = approve === '批准入会';
            if (chinese) await click('切换至简体中文');
            await click(expand);
            const positions = await Promise.all(
              [approve, decline].map((name) =>
                page.getByRole('button', { name, exact: true }).boundingBox(),
              ),
            );
            assert.ok(Math.abs(positions[0].y - positions[1].y) < 5);
            if (chinese) {
              await page
                .getByText('欧阳陈林张黄长姓名测试学生', { exact: true })
                .waitFor();
              await snapshot('administration-zh');
            }
            await click(collapse);
            if (chinese) await click('Switch to English');
          }
        }
        await snapshot('administration');
        recordMoment('confirmation opens');
        await click('Decline application');
        await page.getByText('Decline application?', { exact: true }).waitFor();
        const confirmFocus = page
          .getByRole('button', { name: 'Confirm', exact: true })
          .and(page.locator(':focus'));
        const cancelFocus = page
          .getByRole('button', { name: 'Cancel', exact: true })
          .and(page.locator(':focus'));
        await cancelFocus.waitFor();
        evidence.confirmationFocus.push({
          width: size.width,
          scheme,
          cancelInitiallyFocused: true,
        });
        await page.keyboard.press('Tab');
        await confirmFocus.waitFor();
        await page.keyboard.press('Tab');
        await cancelFocus.waitFor();
        await page.keyboard.press('Shift+Tab');
        await confirmFocus.waitFor();
        await page.keyboard.press('Escape');
        await page
          .getByText('Decline application?', { exact: true })
          .waitFor({ state: 'hidden' });
        assert.equal(
          approved,
          false,
          'cancel leaves the application unchanged',
        );
        await click('Approve membership');
        await page.getByText(/Approval gives the selected students/).waitFor();
        assert.equal(approved, false, 'approval waits for confirmation');
        await click('Confirm');
        await page.getByText('All caught up', { exact: true }).waitFor();
        assert(approved);
        if (size.name === 'desktop' && scheme === 'dark') {
          largeRoster = Array.from({ length: 21 }, (_, i) => ({
            id: 'batch-' + i,
            created_at: '2026-11-29T00:00:00Z',
            profiles: {
              display_name: 'Batch applicant ' + (i + 1),
              class_name: 'A',
            },
          }));
          await click('Refresh applications');
          await page.getByText('Batch applicant 1', { exact: true }).waitFor();
          await click('Multi-select students');
          await click('Select · Batch applicant 1');
          await click('Next');
          await click('Select · Batch applicant 21');
          await page.getByText('2 selected', { exact: true }).waitFor();
          await click('Approve selected');
          await click('Confirm');
          await page
            .getByRole('button', { name: 'Multi-select students', exact: true })
            .waitFor();
          assert.deepEqual(reviewedBatch, {
            p_ids: ['batch-0', 'batch-20'],
            p_approve: true,
          });
          largeRoster = null;
        }
        if (size.name === 'desktop' && scheme === 'light') {
          for (const total of [100, 1000]) {
            const name = (i) => 'Applicant ' + i + ' of ' + total;
            largeRoster = Array.from({ length: total }, (_, index) => ({
              id: 'fixture-' + index,
              created_at: '2026-11-29T00:00:00Z',
              profiles: {
                display_name: name(index + 1),
                class_name: 'A',
                student_id: String(index + 1),
              },
            }));
            const started = performance.now();
            await click('Refresh applications');
            await page.getByText(name(1), { exact: true }).waitFor();
            const firstPageMs = Math.round(performance.now() - started);
            const nextStart = performance.now();
            await click('Next');
            await page.getByText(name(40), { exact: true }).waitFor();
            const nextPageMs = Math.round(performance.now() - nextStart);
            assert.equal(
              await page
                .getByRole('button', {
                  name: 'Approve membership',
                  exact: true,
                })
                .count(),
              20,
            );
            assert.equal(
              await page.getByText(name(41), { exact: true }).count(),
              0,
            );
            console.log(
              `Applications, ${total} fixture records: first page ${firstPageMs} ms, next page ${nextPageMs} ms; 20 rendered.`,
            );
            await click('Previous');
            await page.getByText(name(1), { exact: true }).waitFor();
          }
        }
        if (navigation) {
          controls.navigation = true;
          evidence.navigation.signedIn = await navigation.signedIn();
          role = 'member';
          await navigation.continuation();
          evidence.navigation.continuation = true;
          controls.community = true;
          role = 'member';
          evidence.navigation.community = await navigation.community(
            controls,
            fixture,
          );
          controls.administration = true;
          evidence.navigation.administration = await navigation.administration(
            (value) => {
              role = value;
            },
          );
          controls.accounts = true;
          role = 'member';
          evidence.navigation.accounts = await navigation.accounts(
            controls,
            (value) => {
              role = value;
            },
            () => profileReads,
          );
        }
        if (navigation && process.env.VISUAL_ROLLBACK_EXPORT_DIR) {
          controls.homework = true;
          controls.accounts = false;
          role = 'member';
          const previousRoot = root;
          try {
            evidence.rollback = await checkRollback({
              page,
              origin,
              basePath,
              controls,
              fixture,
              email: user.email,
              restore: () => {
                root = path.resolve(process.env.VISUAL_ROLLBACK_EXPORT_DIR);
              },
            });
          } finally {
            root = previousRoot;
          }
        }
        if (fixture && size.name === 'desktop' && scheme === 'dark') {
          controls.attendanceRecovery = true;
          role = 'super_admin';
          controls.administration = true;
          await page.goto(origin + basePath + '/');
          await exerciseHome(true);
          controls.administration = false;
          await page.goto(origin + basePath + '/attendance-new/');
          await page
            .getByLabel('Session title', { exact: true })
            .fill('Browser attendance recovery');
          await page
            .getByRole('radio', { name: 'Big class', exact: true })
            .click();
          await page
            .getByTestId('expected-students')
            .getByText('4', { exact: true })
            .waitFor();
          await click('Start check-in');
          await page.waitForURL(
            (url) =>
              url.pathname.replace(/\/$/, '') ===
                basePath + '/attendance-session' && url.searchParams.has('id'),
          );
          const createdUrl = page.url();
          const codeHeading = page
            .getByTestId('motion-card')
            .filter({
              has: page.getByRole('heading', {
                name: 'Attendance code',
                exact: true,
              }),
            })
            .getByRole('heading', { name: /^\d{6}$/ });
          const original = await codeHeading.textContent();
          assert.match(original, /^\d{6}$/);
          await page.reload();
          await page
            .getByRole('heading', { name: original, exact: true })
            .waitFor();
          await click('Generate replacement code');
          await click('Confirm');
          await codeHeading.filter({ hasNotText: original }).waitFor();
          const changed = await codeHeading.textContent();
          await page.reload();
          await page
            .getByRole('heading', { name: changed, exact: true })
            .waitFor();
          role = 'admin';
          await page.goto(createdUrl);
          await page
            .getByRole('heading', {
              name: 'Browser attendance recovery',
              exact: true,
            })
            .waitFor();
          assert.equal(
            await page.getByLabel('Six-digit code', { exact: true }).count(),
            0,
          );
          assert.equal(await codeHeading.textContent(), changed);
          evidence.attendanceRecovery = true;
        }
        const video = page.video();
        await context.close();
        if (recordMotion && video)
          await video.saveAs(
            path.join(output, size.name + '-' + scheme + '-motion.webm'),
          );
        console.log(`Checked ${size.name} ${scheme}`);
      }
    }
    assert.ok(checks > 0, 'no viewport matched the provided filters');
    assert.deepEqual(errors, [], 'browser runtime errors');
    if (fixture) {
      evidence.screenChecks = checks;
      fs.writeFileSync(
        path.join(output, 'ux-baseline.json'),
        JSON.stringify(evidence, null, 2) + '\n',
      );
    }
    console.log(
      `Passed: ${checks} viewport/screen checks, animated press + live reduced motion, inline password eye, keyboard signup + code paste, registration validation + verification transition, profile save, member-only navigation, admin approval; no browser errors. Auth is synthetic and selected RPCs run against isolated PGlite.`,
    );
  } finally {
    await browser?.close();
    await fixture?.close();
    server.close();
  }
}
main().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
