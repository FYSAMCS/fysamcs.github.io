# Attendance register

## 使用方式

1. 在「个人资料」选择年级、科系和班级。系统保留无法识别的旧班级，下一次保存时请重新选择。
2. 在「签到」创建场次。日历活动沿用正式场次，临时场次可选择测试模式。每场开启时保存当时的姓名、学号、班级和职位。
3. 普通成员和组长输入签到码。会长、副会长及研教在「干部点名」由管理人员记录出席或缺席。共享 Admin 无须签到。
4. 网页端打开「电子表格」，选择大班或小组和马来西亚日期范围。表头进入场次详情。筛选栏的场次选择器切换当前场次。姓名栏使用范围内最近一次列入名单时的资料。短横线代表无须出席。
5. 点击单元格选择状态。进行中单条即时保存。Shift 连选，Ctrl 或 Command 多选。批量修改须确认人数，关场后更正须填原因。Esc 取消未提交的选择。冲突时重新选择并核对最新值。
6. 签到结束且干部点名已提交后，展开「导出完整名单」。可下载当前场次或日期范围内所有符合条件的场次。姓名和状态筛选仅用于查看。建议在 Excel 使用 XLSX 保留学号、冻结栏及状态颜色。下载文件含个人资料，请保存在学校批准的位置。
7. 在「测试」范围底部预览清除操作。单次清除允许 Admin、研教、会长或副会长。全部清除仅供研教、会长或副会长，覆盖所有小组及日期的已结束测试场次。预览两分钟内有效，输入自己的密码和 DELETE。共享账号只能追踪至账号。正式场次不支持清除。

## Release checklist

- Check the intended Supabase project, backup status and migration history. Review any executive with an existing teacher or student group assignment. Resolve conflicting roles with the school before rollout. Do not clear history as part of the upgrade.
- In staging, apply the pending migrations in order. Confirm the same versions are absent on the approved target before a production rollout.

| Migration                              | Effect                                                                                                                      |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 20261213084734_school_class.sql        | Normalize recognizable classes and validate new self-service changes.                                                       |
| 20261213084736_attendance_register.sql | Keep legacy sessions outside the new grid. Add server authorization, roster snapshots, staff submission and test isolation. |
| 20261213084739_attendance_cleanup.sql  | Add expiring previews, service-only verification and cleanup logs.                                                          |

- Deploy the clear-attendance Edge Function with Supabase's server-side URL, anonymous key and service role key. Keep all privileged keys outside client builds. Confirm the function checks the user token even with gateway JWT verification disabled.
- Exercise a disposable test session in staging. Verify a wrong password cannot delete data, the challenge cannot be reused and official totals remain unchanged. Check ordinary member, group leader, shared Admin, Teach and executive accounts. Release the website only after approval.
- If rollout fails, pause new sessions and restore the previous web build while retaining the new tables. Old clients cannot submit staff attendance. Resolve issues with a forward migration before resuming.

## Optional school Sheets integration

The default build never sends data to Google. For an approved school deployment only:

1. Enable the Sheets API for the school project. Share one private school workbook per scope with the dedicated service account as editor. Verify school ownership and restrict sharing to authorized people. Reserve tabs named `MicroHub-<session UUID>` exclusively for this integration.
2. Set `ATTENDANCE_GOOGLE_SERVICE_ACCOUNT` to the Google service account JSON in Supabase Edge secrets. Set `ATTENDANCE_SHEETS_BY_SCOPE` to a JSON object mapping `big` and each allowed group UUID to its spreadsheet ID. Never put either secret in Expo or Git.
3. Deploy `sync-attendance` separately. Test with a disposable official session in an isolated staging project and an approved private staging workbook. Only then build with `EXPO_PUBLIC_ATTENDANCE_SHEETS=1`.
4. Choose a completed official session, open Export and confirm the transfer. Sync repeats update the same session tab from the server's roster. Edits in Google never flow back. Re-sync manually after corrections. Removing portal permissions does not revoke copies or Google access. Disable the function and remove workbook access to suspend transfers.

## Local browser rehearsal

Use Node 24 and Playwright Chromium. The script uses synthetic authentication on a loopback server. Register reads and edits run against the shipped migrations in disposable PGlite. No hosted project is contacted.

```sh
EXPO_PUBLIC_SUPABASE_URL=https://microhub-preview.supabase.co EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ci_placeholder npm run build:pages
node scripts/register-browser.mjs
```
