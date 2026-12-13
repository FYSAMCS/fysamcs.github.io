import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization,apikey,content-type,x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply(405, 'POST required');
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_ANON_KEY')!;
  const opts = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  };
  const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply(401, 'Sign in again');
  const caller = createClient(url, key, {
    ...opts,
    global: { headers: { Authorization: 'Bearer ' + token } },
  });
  const {
    data: { user },
  } = await caller.auth.getUser(token);
  if (!user?.email) return reply(403, 'Sign in again');
  const args = await req.json().catch(() => null);
  if (
    typeof args?.password !== 'string' ||
    !args.password ||
    args.password.length > 1024 ||
    args.confirmation !== 'DELETE' ||
    typeof args.token !== 'string'
  )
    return reply(400, 'Invalid confirmation');
  const worker = createClient(
    url,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    opts,
  );
  const params = { p_actor: user.id, p_token: args.token };
  const claim = await worker.rpc('attendance_clear_claim', params);
  if (claim.error || claim.data !== true)
    return reply(403, 'Expired or unauthorized request');
  const verifier = createClient(url, key, opts);
  const verified = await verifier.auth.signInWithPassword({
    email: user.email,
    password: args.password,
  });
  if (verified.error || verified.data.user?.id !== user.id)
    return reply(403, 'Password confirmation failed');
  try {
    const { error } = await worker.rpc('attendance_clear_verified', params);
    return error ? reply(409, 'Refresh the selection') : reply(200, 'Cleared');
  } finally {
    await verifier.auth.signOut({ scope: 'local' });
  }
});
