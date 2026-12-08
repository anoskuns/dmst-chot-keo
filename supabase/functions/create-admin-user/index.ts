/**
 * Supabase Edge Function: create-admin-user
 * Server-side only — safely creates a Supabase Auth user and inserts a row into public.admin_profiles.
 *
 * Security controls:
 * 1. Verifies caller's Bearer JWT using Supabase Auth.
 * 2. Confirms caller has an active `super_admin` row in `public.admin_profiles`.
 * 3. Uses server-only `SUPABASE_SERVICE_ROLE_KEY` exclusively inside the Edge Function runtime.
 * 4. Restricts CORS to the configured `ALLOWED_ORIGIN` environment variable.
 *
 * Deploy:
 *   supabase functions deploy create-admin-user
 */

// @ts-expect-error Deno URL import resolved by Supabase Edge Runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Promise<Response> | Response) => void;
};

const VALID_ROLES = new Set(['super_admin', 'editor', 'viewer']);

function buildCorsHeaders(req: Request): Record<string, string> {
  const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN')?.trim();
  const requestOrigin = req.headers.get('Origin') ?? '';
  const originHeader =
    allowedOrigin && requestOrigin === allowedOrigin ? allowedOrigin : allowedOrigin || '';

  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
  if (originHeader) {
    headers['Access-Control-Allow-Origin'] = originHeader;
    headers['Vary'] = 'Origin';
  }
  return headers;
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: corsHeaders,
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server environment is not configured' }), {
      status: 500,
      headers: corsHeaders,
    });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return new Response(JSON.stringify({ error: 'Missing Authorization token' }), {
      status: 401,
      headers: corsHeaders,
    });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Verify caller JWT
  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
      status: 401,
      headers: corsHeaders,
    });
  }

  // 2. Verify caller is an active super_admin in public.admin_profiles
  const { data: callerProfile, error: profileErr } = await supabaseAdmin
    .from('admin_profiles')
    .select('role, is_active')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (profileErr || !callerProfile || !callerProfile.is_active || callerProfile.role !== 'super_admin') {
    return new Response(JSON.stringify({ error: 'Forbidden: Super Admin access required' }), {
      status: 403,
      headers: corsHeaders,
    });
  }

  // 3. Validate request body
  let body: { email?: string; password?: string; display_name?: string; role?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers: corsHeaders,
    });
  }

  const email = (body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';
  const displayName = (body.display_name ?? '').trim();
  const role = (body.role ?? 'editor').trim();

  if (!email || !email.includes('@')) {
    return new Response(JSON.stringify({ error: 'Valid email is required' }), {
      status: 400,
      headers: corsHeaders,
    });
  }
  if (password.length < 8) {
    return new Response(JSON.stringify({ error: 'Password must be at least 8 characters' }), {
      status: 400,
      headers: corsHeaders,
    });
  }
  if (!VALID_ROLES.has(role)) {
    return new Response(JSON.stringify({ error: 'Role must be super_admin, editor, or viewer' }), {
      status: 400,
      headers: corsHeaders,
    });
  }

  // 4. Create Auth user + admin_profiles row
  const { data: createdAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createErr || !createdAuth.user) {
    return new Response(JSON.stringify({ error: createErr?.message ?? 'Failed to create user' }), {
      status: 400,
      headers: corsHeaders,
    });
  }

  const { data: createdProfile, error: insertErr } = await supabaseAdmin
    .from('admin_profiles')
    .insert({
      user_id: createdAuth.user.id,
      email,
      display_name: displayName || email.split('@')[0],
      role,
      is_active: true,
    })
    .select('user_id, email, display_name, role, is_active, created_at')
    .single();

  if (insertErr) {
    // Roll back Auth user if admin_profiles insert fails
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id);
    return new Response(JSON.stringify({ error: insertErr.message }), {
      status: 500,
      headers: corsHeaders,
    });
  }

  return new Response(JSON.stringify({ admin: createdProfile }), {
    status: 201,
    headers: corsHeaders,
  });
});
