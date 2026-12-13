import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { SignJWT, importPKCS8 } from 'npm:jose@6';
import { sheetUpdate } from './sheet.ts';
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization,apikey,content-type,x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
const audience = 'https://oauth2.googleapis.com/token';
async function accessToken() {
  const account = JSON.parse(
    Deno.env.get('ATTENDANCE_GOOGLE_SERVICE_ACCOUNT')!,
  );
  const jwt = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/spreadsheets',
  })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(account.client_email)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(await importPKCS8(account.private_key, 'RS256'));
  const response = await fetch(audience, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!response.ok) throw Error('Authorization failed');
  return (await response.json()).access_token;
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply(405, 'POST required');
  try {
    const token = req.headers
      .get('Authorization')
      ?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply(401, 'Sign in again');
    const caller = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: 'Bearer ' + token } },
      },
    );
    const {
      data: { user },
    } = await caller.auth.getUser(token);
    if (!user) return reply(401, 'Sign in again');
    const args = await req.json();
    const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
    if (
      !uuid.test(args.id) ||
      !(args.group === null || uuid.test(args.group)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(args.day)
    )
      return reply(400, 'Invalid selection');
    const { data, error } = await caller.rpc('attendance_register', {
      p_group: args.group,
      p_type: 'official',
      p_from: args.day,
      p_until: args.day,
      p_export: [args.id],
    });
    if (error || data?.length !== 1) return reply(403, 'Session unavailable');
    const destinations = JSON.parse(
      Deno.env.get('ATTENDANCE_SHEETS_BY_SCOPE') ?? '{}',
    );
    const destination = destinations[args.group ?? 'big'];
    if (typeof destination !== 'string' || !/^[-\w]{20,}$/.test(destination))
      return reply(409, 'Scope not configured');
    const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + destination;
    const auth = { Authorization: 'Bearer ' + (await accessToken()) };
    const metadata = await fetch(
      base + '?fields=sheets.properties(sheetId,title)',
      { headers: auth },
    );
    if (!metadata.ok) return reply(502, 'School spreadsheet unavailable');
    const title = 'MicroHub-' + data[0].id;
    const prior = (await metadata.json()).sheets.find(
      (s: { properties: { title: string } }) => s.properties.title === title,
    );
    const update = sheetUpdate(data[0], prior?.properties.sheetId);
    const result = await fetch(base + ':batchUpdate', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    return result.ok ? reply(200, 'Synced') : reply(502, 'Sync failed');
  } catch {
    return reply(502, 'Check the school spreadsheet configuration');
  }
});
