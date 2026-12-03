-- Password Policy & Self-Service/Admin Password Management (batch 16).
--
-- Gap found while scoping the rest of STEP19 Phase A ("Security Hardening"):
-- there was, until this migration, NO WAY for a user to change their own
-- password, and no way for an admin to reset another user's password,
-- after the account was created. `POST /users` hardcoded an 8-character
-- minimum inline and that was the entire password policy surface in this
-- codebase. This batch fixes that and adds the configurable policy layer
-- the original Python system's STEP19 Phase A specified
-- (`password_policies`/`account_policies`), adapted to this codebase's
-- existing `system_settings` key/value store rather than a new table --
-- see deviation #1 below.
--
-- Disclosed deviations from the original Python STEP19 Phase A design:
--
-- 1. No new `password_policies`/`account_policies` tables, and no
--    versioning/approval workflow for policy changes. This codebase
--    already has a working, permission-gated, SYSTEM/ORGANIZATION-scoped
--    key/value settings store (`system_settings`, see
--    app/api/v1/settings/route.ts's own documented design). Re-using it
--    for `password_policy.*` keys is simpler, consistent with how the
--    Settings page already works, and avoids inventing a second
--    configuration mechanism and a second UI for it. Policy changes are
--    NOT versioned or approval-gated -- any user with `settings.write`
--    (SUPER_ADMIN system-wide, ORG_ADMIN for their own org) can change
--    them immediately, same as every other setting in this store.
-- 2. Per the project's own STEP1 blueprint (section 25.1) and current
--    NIST SP 800-63B guidance, this batch does NOT add mandatory
--    character-class complexity rules (uppercase/digit/symbol) or forced
--    periodic rotation -- both are explicitly called out in the blueprint
--    as outdated practices that push users toward weaker, predictable
--    passwords. The two evidence-based controls implemented are: a
--    configurable minimum length, and rejection of password reuse against
--    the user's own history.
-- 3. No breached-password-list check (e.g. a Have I Been Pwned-style
--    k-anonymity lookup). That would be a reasonable future addition but
--    needs an explicit decision about calling an external service with
--    even a partial password hash, which is out of scope for this batch.
-- 4. No "forgot password" (unauthenticated, email-link-based) self-reset
--    flow. This codebase has no SMTP/email-sending integration anywhere
--    (the same honest gap the original STEP19 report disclosed for Email
--    OTP: "resolve to NOT_CONFIGURED... rather than a fake success"). A
--    user who forgets their password and cannot sign in must ask an
--    ORG_ADMIN/SUPER_ADMIN to reset it via the new admin endpoint below.
-- 5. `password_history` rows are never pruned. Every password a user has
--    ever set stays in this table indefinitely (only the hash, same
--    at-rest posture as `users.password_hash` itself) so reuse can always
--    be checked against the full history, not just the policy's current
--    `history_count` cutoff -- the cutoff is applied by LIMITing the
--    query, not by deleting rows. A cleanup/retention job would be a
--    reasonable follow-up, same honest caveat as this project's own STEP1
--    blueprint already noted for `user_sessions` ("never pruned").

CREATE TABLE public.password_history (
    id uuid NOT NULL PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.users(id),
    password_hash character varying(255) NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX idx_password_history_user_id ON public.password_history (user_id, created_at DESC);

-- System-wide default policy (organization_id IS NULL), matching the
-- existing system_settings convention (see
-- command_center_health_weights for the same global-default-row
-- pattern). An ORG_ADMIN can override any of these for their own
-- organization by PATCHing the same key via the existing
-- /api/v1/settings/[key] endpoint -- no new endpoint needed.
--
-- Values: min_length 12 (blueprint's own recommendation, up from the
-- previously-hardcoded 8); history_count 5 (reject reuse of the last 5
-- passwords; 0 disables the check); max_failed_attempts 5 and
-- lockout_duration_minutes 15 (both match the behavior that was
-- previously hardcoded in app/api/v1/auth/login/route.ts, now made
-- configurable instead of changing behavior silently).
INSERT INTO public.system_settings (id, organization_id, key, value, created_at, updated_at, created_by, updated_by) VALUES
  ('f6a1b2c3-1001-4a5b-8c6d-7e8f9a0b1601', NULL, 'password_policy.min_length', '12', now(), now(), NULL, NULL),
  ('f6a1b2c3-1001-4a5b-8c6d-7e8f9a0b1602', NULL, 'password_policy.history_count', '5', now(), now(), NULL, NULL),
  ('f6a1b2c3-1001-4a5b-8c6d-7e8f9a0b1603', NULL, 'password_policy.max_failed_attempts', '5', now(), now(), NULL, NULL),
  ('f6a1b2c3-1001-4a5b-8c6d-7e8f9a0b1604', NULL, 'password_policy.lockout_duration_minutes', '15', now(), now(), NULL, NULL);
