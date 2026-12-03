-- Authentication & Session Security (batch 15, Security Hardening Part 1
-- -- Identity & Access Security slice of the original STEP19 Phase A).
--
-- Context: before building this batch, the full schema and auth code path
-- were checked rather than trusting the backlog's own "Security Hardening
-- (Phase B/C)" label, which turned out to be inaccurate -- essentially
-- NOTHING from STEP19 (Phases A through E: IAM hardening, MFA, session
-- security, RBAC/ABAC, PAM, API security engine, OT/IT network security,
-- certificates, secrets, data classification, audit hardening, security
-- event monitoring, incident/vulnerability management, backup/DR,
-- business continuity, security configuration management) exists in this
-- TS rewrite yet -- only a basic `user_sessions` table (created in the
-- very first migration, and never once written to or read by any route)
-- and one `security.api.manage` permission tied to the existing API-key
-- feature. This is disclosed here so the backlog record is accurate going
-- forward, and because the true gap is large enough that it needs to be
-- phased like Decision Support was (Phase A/B/C across 3 batches) rather
-- than attempted as one batch. This batch covers the most foundational,
-- highest real-world-risk slice first: the login path currently issues a
-- single stateless JWT with no second factor, no revocation, and no
-- visibility into active sessions at all -- a stolen password is a full,
-- unrevocable (short of waiting out the 60-minute token lifetime) account
-- compromise. This batch fixes that specifically; the rest of Phase A
-- (password policy configuration, account roles, PAM, ABAC, API security
-- engine) and Phases B-E (OT/IT network security, certs/secrets, incident/
-- vulnerability management, backup/DR) are deliberately left for future
-- batches.
--
-- Disclosed deviations:
-- 1. `user_sessions.refresh_token_hash` (from the very first migration)
--    is left untouched and unused. Its name suggests the original design
--    intended a refresh-token pair; this batch does not introduce real
--    refresh tokens (a bigger change to the whole client token-handling
--    flow) -- it repurposes the table purely as an ACCESS-TOKEN
--    revocation/audit list, keyed by the token's own `jti` claim (which
--    the JWT already carried since the very first migration but was
--    never checked against anything).
-- 2. TOTP secrets are stored directly (not separately encrypted at rest
--    beyond whatever the hosting database provides) because TOTP
--    verification inherently requires the raw secret to be readable
--    server-side -- this is standard practice for a TOTP implementation,
--    not a shortcut, and is the same at-rest posture `users.password_hash`
--    already has (a hash, not reversible, is not possible for a secret
--    that must be read back to compute a code).
-- 3. Changing authenticator app requires disabling MFA first (with
--    password re-entry) and enrolling again, rather than a dual pending/
--    active-secret design that would let a new enrollment be verified
--    without disturbing the currently-working one. Simpler and safer for
--    this batch; the small usability cost is disclosed rather than
--    silently accepted.
-- 4. `last_used_at` on a session is set once, at creation (login time),
--    not refreshed on every authenticated request -- avoiding a write on
--    every single API call across the whole app for a "last seen"
--    precision this batch doesn't need.
-- 5. No new permissions are added. Every new endpoint in this batch is
--    self-service -- a user enrolling/disabling their OWN MFA, listing/
--    revoking their OWN sessions -- gated only by being authenticated,
--    same precedent as the Notifications page in Decision Support Phase C.
-- 6. Deploying this migration logs out every currently-active production
--    user: a token minted before this deploy has no matching
--    `user_sessions` row (the login route only starts inserting one from
--    this commit onward), so the new session check correctly rejects it.
--    Given the access token's own 60-minute lifetime, every such token
--    would have expired within the hour regardless -- this is a one-time,
--    self-healing side effect of the deploy, not a bug, and is called out
--    here so it isn't mistaken for one when observed.

ALTER TABLE public.user_sessions
  ADD COLUMN jti uuid,
  ADD COLUMN ip_address character varying(64),
  ADD COLUMN user_agent character varying(500),
  ADD COLUMN last_used_at timestamp with time zone;

CREATE UNIQUE INDEX uq_user_sessions_jti ON public.user_sessions (jti) WHERE jti IS NOT NULL;
CREATE INDEX idx_user_sessions_user_id ON public.user_sessions (user_id);

CREATE TABLE public.mfa_enrollments (
    id uuid NOT NULL PRIMARY KEY,
    user_id uuid NOT NULL UNIQUE REFERENCES public.users(id),
    secret character varying(64) NOT NULL,
    status character varying(20) NOT NULL,
    enrolled_at timestamp with time zone NOT NULL DEFAULT now(),
    verified_at timestamp with time zone,
    disabled_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chk_mfa_enrollment_status CHECK (status IN ('PENDING', 'ACTIVE', 'DISABLED'))
);

CREATE TABLE public.mfa_recovery_codes (
    id uuid NOT NULL PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.users(id),
    code_hash character varying(255) NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX idx_mfa_recovery_codes_user_id ON public.mfa_recovery_codes (user_id);
