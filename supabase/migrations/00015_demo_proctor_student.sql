-- Demo-only account for end-to-end proctoring tests.
-- Apply through Supabase SQL/Migration tooling with an authorized migration role.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
    v_user_id CONSTANT UUID := '45454545-4545-4545-4545-454545454545';
    v_email CONSTANT TEXT := 'demo.proctor.student@dataspace.academy';
    v_password CONSTANT TEXT := 'DemoProctor!2026';
BEGIN
    INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        phone_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        is_super_admin,
        created_at,
        updated_at,
        last_sign_in_at
    )
    VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id,
        'authenticated',
        'authenticated',
        v_email,
        crypt(v_password, gen_salt('bf')),
        timezone('utc', now()),
        timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Demo Proctor Student","phone":"+919999990001","provisioned_by_admin":true}'::jsonb,
        false,
        timezone('utc', now()),
        timezone('utc', now()),
        timezone('utc', now())
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        encrypted_password = EXCLUDED.encrypted_password,
        email_confirmed_at = EXCLUDED.email_confirmed_at,
        phone_confirmed_at = EXCLUDED.phone_confirmed_at,
        raw_app_meta_data = EXCLUDED.raw_app_meta_data,
        raw_user_meta_data = EXCLUDED.raw_user_meta_data,
        updated_at = timezone('utc', now());

    INSERT INTO auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
    )
    VALUES (
        v_user_id,
        v_user_id,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email),
        'email',
        v_user_id::text,
        timezone('utc', now()),
        timezone('utc', now()),
        timezone('utc', now())
    )
    ON CONFLICT (provider, provider_id) DO UPDATE SET
        identity_data = EXCLUDED.identity_data,
        user_id = EXCLUDED.user_id,
        updated_at = timezone('utc', now());
END $$;

INSERT INTO public.profiles (
    id,
    display_name,
    email,
    phone,
    role,
    is_active,
    approval_status,
    must_change_password,
    email_verified,
    phone_verified,
    batch_name
)
VALUES (
    '45454545-4545-4545-4545-454545454545',
    'Demo Proctor Student',
    'demo.proctor.student@dataspace.academy',
    '+919999990001',
    'student',
    true,
    'approved',
    false,
    true,
    true,
    'Proctoring Demo'
)
ON CONFLICT (id) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    email = EXCLUDED.email,
    phone = EXCLUDED.phone,
    role = 'student',
    is_active = true,
    approval_status = 'approved',
    locked_at = NULL,
    locked_reason = NULL,
    must_change_password = false,
    email_verified = true,
    phone_verified = true,
    batch_name = EXCLUDED.batch_name;
