-- Adds API Client / API Key management tables (ported from the original
-- platform's STEP19 Phase A security module), plus the one permission code
-- (security.api.manage) those endpoints require, granted to SUPER_ADMIN and
-- ORG_ADMIN -- the only two roles broad enough to hold every scope they'd
-- need to grant an API key (assert_scopes_grantable requires the actor to
-- already hold every scope being granted).

CREATE TABLE public.api_clients (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    name character varying(255) NOT NULL,
    description text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    is_active boolean NOT NULL DEFAULT true,
    deleted_at timestamp with time zone
);

CREATE INDEX idx_api_clients_organization_id ON public.api_clients (organization_id);

CREATE TABLE public.api_keys (
    id uuid NOT NULL PRIMARY KEY,
    api_client_id uuid NOT NULL REFERENCES public.api_clients(id),
    key_prefix character varying(16) NOT NULL,
    key_hash character varying(255) NOT NULL UNIQUE,
    scopes jsonb NOT NULL DEFAULT '[]'::jsonb,
    expires_at timestamp with time zone,
    revoked_at timestamp with time zone,
    last_used_at timestamp with time zone,
    rate_limit_override integer,
    allowed_ip_ranges jsonb,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);

CREATE INDEX idx_api_keys_api_client_id ON public.api_keys (api_client_id);
CREATE INDEX idx_api_keys_key_prefix ON public.api_keys (key_prefix);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by)
VALUES ('f1b4c2d6-6b0a-4c1a-9c2e-7a1e9f6b2a11', 'security.api.manage', 'security', 'manage', now(), now(), NULL, NULL);

-- SUPER_ADMIN
INSERT INTO public.role_permissions (role_id, permission_id)
VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'f1b4c2d6-6b0a-4c1a-9c2e-7a1e9f6b2a11');

-- ORG_ADMIN
INSERT INTO public.role_permissions (role_id, permission_id)
VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'f1b4c2d6-6b0a-4c1a-9c2e-7a1e9f6b2a11');
