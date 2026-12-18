// Supabase Edge Function: create-trainer
// Provisions a new Trainer account in Supabase Auth + public.profiles.
// Caller MUST be an authenticated active Administrator.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Edge Function environment is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
      return new Response(JSON.stringify({ error: 'Missing Authorization Bearer token.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verify caller identity using their JWT
    const { data: callerData, error: callerErr } = await adminClient.auth.getUser(jwt);
    if (callerErr || !callerData.user) {
      return new Response(JSON.stringify({ error: `Authentication required: ${callerErr?.message || 'Invalid session token'}` }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', callerData.user.id)
      .maybeSingle();

    if (profErr) {
      return new Response(JSON.stringify({ error: `Profile lookup failed: ${profErr.message}` }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!callerProfile || !callerProfile.is_active || callerProfile.role !== 'admin') {
      return new Response(
        JSON.stringify({
          error: `Forbidden: Only Administrators can create Trainer accounts (detected role: ${callerProfile?.role || 'none'}, active: ${callerProfile?.is_active ?? false}).`,
        }),
        {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const body = await req.json();
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const temporaryPassword = String(body.temporaryPassword || '');
    const batchName = String(body.batchName || '').trim() || null;
    const cohortId = String(body.cohortId || '').trim() || null;
    const cohortName = String(body.cohortName || '').trim() || null;

    if (fullName.length < 2) {
      return new Response(JSON.stringify({ error: 'Trainer full name must be at least 2 characters.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return new Response(JSON.stringify({ error: 'Valid trainer email is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (temporaryPassword.length < 8) {
      return new Response(JSON.stringify({ error: 'Temporary password must be at least 8 characters.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check if this email already exists in public.profiles
    const { data: existingProf } = await adminClient
      .from('profiles')
      .select('id, role')
      .eq('email', email)
      .maybeSingle();

    if (existingProf) {
      return new Response(
        JSON.stringify({
          error: `An account with email "${email}" already exists in the database (role: ${existingProf.role}).`,
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Create Trainer in Supabase Auth (auto-confirmed so trainer can log in immediately)
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        provisioned_by_admin: true,
      },
    });

    if (createErr || !created.user) {
      return new Response(
        JSON.stringify({
          error: `Could not create trainer "${email}": ${createErr?.message || 'Unable to create trainer Auth user.'}`,
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Ensure profile has role='trainer', approval_status='approved', must_change_password=true, batch_name, cohort_id
    const { data: rpcData, error: rpcErr } = await adminClient.rpc('service_provision_trainer_profile', {
      p_user_id: created.user.id,
      p_display_name: fullName,
      p_email: email,
      p_batch_name: batchName,
      p_cohort_id: cohortId,
      p_cohort_name: cohortName,
    });

    if (rpcErr) {
      // Fallback to direct upsert if 00013 RPC hasn't been applied yet
      const { error: updateErr } = await adminClient
        .from('profiles')
        .upsert({
          id: created.user.id,
          display_name: fullName,
          email,
          role: 'trainer',
          is_active: true,
          approval_status: 'approved',
          must_change_password: true,
          email_verified: true,
          batch_name: batchName,
          cohort_id: cohortId,
        });
      if (updateErr) {
        return new Response(JSON.stringify({ error: `Trainer Auth created, but profile update failed: ${updateErr.message}` }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    await adminClient.from('audit_logs').insert({
      actor_id: callerData.user.id,
      actor_role: 'admin',
      action: 'PROVISION_TRAINER_ACCOUNT',
      target_type: 'profiles',
      target_id: created.user.id,
      after_payload: {
        email,
        display_name: fullName,
        role: 'trainer',
        must_change_password: true,
        batch_name: batchName,
        cohort_id: rpcData?.cohort_id || cohortId,
      },
    });

    return new Response(
      JSON.stringify({
        trainer: {
          id: created.user.id,
          email,
          displayName: fullName,
          role: 'trainer',
          mustChangePassword: true,
          batchName,
          cohortId: rpcData?.cohort_id || cohortId,
        },
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
