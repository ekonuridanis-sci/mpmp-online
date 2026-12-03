--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alert_rules; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.alert_rules (
    id uuid NOT NULL,
    code character varying(60) NOT NULL,
    name character varying(150) NOT NULL,
    kpi_code character varying(60) NOT NULL,
    direction character varying(20) NOT NULL,
    warning_threshold numeric(14,4),
    critical_threshold numeric(14,4),
    is_active boolean NOT NULL,
    is_demo boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: alerts; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.alerts (
    id uuid NOT NULL,
    rule_id uuid NOT NULL,
    machine_id uuid NOT NULL,
    batch_id uuid,
    kpi_code character varying(60) NOT NULL,
    severity character varying(20) NOT NULL,
    status character varying(20) NOT NULL,
    value numeric(14,4),
    message character varying(500),
    acknowledged_by uuid,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: areas; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.areas (
    id uuid NOT NULL,
    site_id uuid NOT NULL,
    parent_id uuid,
    name character varying(150) NOT NULL,
    code character varying(50) NOT NULL,
    path character varying(500),
    status character varying(20) NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid,
    is_active boolean NOT NULL,
    deleted_at timestamp with time zone
);



--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.audit_logs (
    id uuid NOT NULL,
    actor_id uuid,
    organization_id uuid,
    action character varying(80) NOT NULL,
    entity_type character varying(60) NOT NULL,
    entity_id uuid,
    old_values json,
    new_values json,
    reason character varying(500),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: calculation_results; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.calculation_results (
    id uuid NOT NULL,
    batch_id uuid NOT NULL,
    machine_id uuid NOT NULL,
    kpi_code character varying(60) NOT NULL,
    engine_key character varying(80) NOT NULL,
    version character varying(20) NOT NULL,
    status character varying(30) NOT NULL,
    value numeric(20,6),
    unit character varying(30),
    message character varying(500),
    trace json,
    is_latest boolean NOT NULL,
    is_demo boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: emission_factors; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.emission_factors (
    id uuid NOT NULL,
    fuel_type_code integer NOT NULL,
    fuel_name character varying(80) NOT NULL,
    co2_kg_per_gj numeric(14,6) NOT NULL,
    ch4_kg_per_gj numeric(14,6) NOT NULL,
    n2o_kg_per_gj numeric(14,6) NOT NULL,
    gwp_ch4 numeric(10,2) NOT NULL,
    gwp_n2o numeric(10,2) NOT NULL,
    is_demo boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: machine_parameters; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.machine_parameters (
    id uuid NOT NULL,
    machine_id uuid NOT NULL,
    parameter_definition_id uuid NOT NULL,
    enabled boolean NOT NULL,
    unit_override_id uuid,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: machine_types; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.machine_types (
    id uuid NOT NULL,
    code character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    calc_module_key character varying(50),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: machines; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.machines (
    id uuid NOT NULL,
    organization_id uuid NOT NULL,
    site_id uuid NOT NULL,
    area_id uuid,
    machine_type_id uuid NOT NULL,
    code character varying(50) NOT NULL,
    name character varying(150) NOT NULL,
    status character varying(20) NOT NULL,
    rated_capacity numeric(14,4),
    rated_capacity_unit character varying(30),
    is_demo boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid,
    is_active boolean NOT NULL,
    deleted_at timestamp with time zone
);



--
-- Name: maintenance_requests; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.maintenance_requests (
    id uuid NOT NULL,
    machine_id uuid NOT NULL,
    source_type character varying(20) NOT NULL,
    alert_id uuid,
    problem_description text NOT NULL,
    severity character varying(20) NOT NULL,
    status character varying(20) NOT NULL,
    requested_by uuid,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: measurement_batches; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.measurement_batches (
    id uuid NOT NULL,
    machine_id uuid NOT NULL,
    code character varying(60) NOT NULL,
    period_date date NOT NULL,
    status character varying(20) NOT NULL,
    is_demo boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: measurements; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.measurements (
    id uuid NOT NULL,
    batch_id uuid NOT NULL,
    parameter_definition_id uuid NOT NULL,
    value_raw numeric(20,6),
    unit_raw_id uuid,
    value_normalized numeric(20,6),
    unit_normalized_id uuid,
    validation_status character varying(20) NOT NULL,
    validation_messages character varying(1000),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: organizations; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.organizations (
    id uuid NOT NULL,
    name character varying(150) NOT NULL,
    code character varying(50) NOT NULL,
    status character varying(20) NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid,
    is_active boolean NOT NULL,
    deleted_at timestamp with time zone
);



--
-- Name: parameter_definitions; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.parameter_definitions (
    id uuid NOT NULL,
    machine_type_id uuid NOT NULL,
    code character varying(60) NOT NULL,
    name character varying(150) NOT NULL,
    category character varying(30) NOT NULL,
    default_unit_id uuid,
    input_method character varying(20) NOT NULL,
    is_required boolean NOT NULL,
    soft_min numeric(20,6),
    soft_max numeric(20,6),
    hard_min numeric(20,6),
    hard_max numeric(20,6),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: permissions; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.permissions (
    id uuid NOT NULL,
    code character varying(80) NOT NULL,
    resource character varying(50) NOT NULL,
    action character varying(50) NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.role_permissions (
    role_id uuid NOT NULL,
    permission_id uuid NOT NULL
);



--
-- Name: roles; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.roles (
    id uuid NOT NULL,
    code character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    description character varying(255),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: sites; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.sites (
    id uuid NOT NULL,
    organization_id uuid NOT NULL,
    name character varying(150) NOT NULL,
    code character varying(50) NOT NULL,
    status character varying(20) NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid,
    is_active boolean NOT NULL,
    deleted_at timestamp with time zone
);



--
-- Name: system_settings; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.system_settings (
    id uuid NOT NULL,
    organization_id uuid,
    key character varying(100) NOT NULL,
    value character varying(500) NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: unit_dimensions; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.unit_dimensions (
    id uuid NOT NULL,
    code character varying(40) NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: units; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.units (
    id uuid NOT NULL,
    dimension_id uuid NOT NULL,
    code character varying(20) NOT NULL,
    name character varying(60) NOT NULL,
    factor_to_base numeric(20,10) NOT NULL,
    offset_to_base numeric(20,10) NOT NULL,
    is_gauge boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role_id uuid NOT NULL
);



--
-- Name: user_sessions; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.user_sessions (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    refresh_token_hash character varying(255) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: users; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.users (
    id uuid NOT NULL,
    organization_id uuid,
    email character varying(255) NOT NULL,
    full_name character varying(150) NOT NULL,
    password_hash character varying(255) NOT NULL,
    status character varying(20) NOT NULL,
    failed_login_count integer NOT NULL,
    locked_until timestamp with time zone,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid,
    is_active boolean NOT NULL,
    deleted_at timestamp with time zone
);



--
-- Name: work_orders; Type: TABLE; Schema: public; Owner: mpmp
--

CREATE TABLE public.work_orders (
    id uuid NOT NULL,
    request_id uuid,
    machine_id uuid NOT NULL,
    title character varying(200) NOT NULL,
    maintenance_type character varying(30) NOT NULL,
    priority character varying(20) NOT NULL,
    status character varying(20) NOT NULL,
    scheduled_date date,
    notes text,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    created_by uuid,
    updated_by uuid
);



--
-- Name: alert_rules alert_rules_code_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.alert_rules
    ADD CONSTRAINT alert_rules_code_key UNIQUE (code);


--
-- Name: alert_rules alert_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.alert_rules
    ADD CONSTRAINT alert_rules_pkey PRIMARY KEY (id);


--
-- Name: alerts alerts_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.alerts
    ADD CONSTRAINT alerts_pkey PRIMARY KEY (id);


--
-- Name: areas areas_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.areas
    ADD CONSTRAINT areas_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: calculation_results calculation_results_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.calculation_results
    ADD CONSTRAINT calculation_results_pkey PRIMARY KEY (id);


--
-- Name: emission_factors emission_factors_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.emission_factors
    ADD CONSTRAINT emission_factors_pkey PRIMARY KEY (id);


--
-- Name: machine_parameters machine_parameters_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machine_parameters
    ADD CONSTRAINT machine_parameters_pkey PRIMARY KEY (id);


--
-- Name: machine_types machine_types_code_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machine_types
    ADD CONSTRAINT machine_types_code_key UNIQUE (code);


--
-- Name: machine_types machine_types_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machine_types
    ADD CONSTRAINT machine_types_pkey PRIMARY KEY (id);


--
-- Name: machines machines_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_pkey PRIMARY KEY (id);


--
-- Name: maintenance_requests maintenance_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_pkey PRIMARY KEY (id);


--
-- Name: measurement_batches measurement_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.measurement_batches
    ADD CONSTRAINT measurement_batches_pkey PRIMARY KEY (id);


--
-- Name: measurements measurements_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.measurements
    ADD CONSTRAINT measurements_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_code_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_code_key UNIQUE (code);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: parameter_definitions parameter_definitions_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.parameter_definitions
    ADD CONSTRAINT parameter_definitions_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_code_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_code_key UNIQUE (code);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (role_id, permission_id);


--
-- Name: roles roles_code_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_code_key UNIQUE (code);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: sites sites_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.sites
    ADD CONSTRAINT sites_pkey PRIMARY KEY (id);


--
-- Name: system_settings system_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.system_settings
    ADD CONSTRAINT system_settings_pkey PRIMARY KEY (id);


--
-- Name: unit_dimensions unit_dimensions_code_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.unit_dimensions
    ADD CONSTRAINT unit_dimensions_code_key UNIQUE (code);


--
-- Name: unit_dimensions unit_dimensions_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.unit_dimensions
    ADD CONSTRAINT unit_dimensions_pkey PRIMARY KEY (id);


--
-- Name: units units_code_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_code_key UNIQUE (code);


--
-- Name: units units_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: user_sessions user_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: work_orders work_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_pkey PRIMARY KEY (id);


--
-- Name: alerts alerts_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.alerts
    ADD CONSTRAINT alerts_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.measurement_batches(id);


--
-- Name: alerts alerts_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.alerts
    ADD CONSTRAINT alerts_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id);


--
-- Name: alerts alerts_rule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.alerts
    ADD CONSTRAINT alerts_rule_id_fkey FOREIGN KEY (rule_id) REFERENCES public.alert_rules(id);


--
-- Name: areas areas_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.areas
    ADD CONSTRAINT areas_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.areas(id);


--
-- Name: areas areas_site_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.areas
    ADD CONSTRAINT areas_site_id_fkey FOREIGN KEY (site_id) REFERENCES public.sites(id);


--
-- Name: audit_logs audit_logs_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id);


--
-- Name: audit_logs audit_logs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);


--
-- Name: calculation_results calculation_results_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.calculation_results
    ADD CONSTRAINT calculation_results_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.measurement_batches(id);


--
-- Name: calculation_results calculation_results_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.calculation_results
    ADD CONSTRAINT calculation_results_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id);


--
-- Name: machine_parameters machine_parameters_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machine_parameters
    ADD CONSTRAINT machine_parameters_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id);


--
-- Name: machine_parameters machine_parameters_parameter_definition_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machine_parameters
    ADD CONSTRAINT machine_parameters_parameter_definition_id_fkey FOREIGN KEY (parameter_definition_id) REFERENCES public.parameter_definitions(id);


--
-- Name: machine_parameters machine_parameters_unit_override_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machine_parameters
    ADD CONSTRAINT machine_parameters_unit_override_id_fkey FOREIGN KEY (unit_override_id) REFERENCES public.units(id);


--
-- Name: machines machines_area_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_area_id_fkey FOREIGN KEY (area_id) REFERENCES public.areas(id);


--
-- Name: machines machines_machine_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_machine_type_id_fkey FOREIGN KEY (machine_type_id) REFERENCES public.machine_types(id);


--
-- Name: machines machines_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);


--
-- Name: machines machines_site_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_site_id_fkey FOREIGN KEY (site_id) REFERENCES public.sites(id);


--
-- Name: maintenance_requests maintenance_requests_alert_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_alert_id_fkey FOREIGN KEY (alert_id) REFERENCES public.alerts(id);


--
-- Name: maintenance_requests maintenance_requests_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id);


--
-- Name: measurement_batches measurement_batches_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.measurement_batches
    ADD CONSTRAINT measurement_batches_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id);


--
-- Name: measurements measurements_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.measurements
    ADD CONSTRAINT measurements_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.measurement_batches(id);


--
-- Name: measurements measurements_parameter_definition_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.measurements
    ADD CONSTRAINT measurements_parameter_definition_id_fkey FOREIGN KEY (parameter_definition_id) REFERENCES public.parameter_definitions(id);


--
-- Name: measurements measurements_unit_normalized_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.measurements
    ADD CONSTRAINT measurements_unit_normalized_id_fkey FOREIGN KEY (unit_normalized_id) REFERENCES public.units(id);


--
-- Name: measurements measurements_unit_raw_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.measurements
    ADD CONSTRAINT measurements_unit_raw_id_fkey FOREIGN KEY (unit_raw_id) REFERENCES public.units(id);


--
-- Name: parameter_definitions parameter_definitions_default_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.parameter_definitions
    ADD CONSTRAINT parameter_definitions_default_unit_id_fkey FOREIGN KEY (default_unit_id) REFERENCES public.units(id);


--
-- Name: parameter_definitions parameter_definitions_machine_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.parameter_definitions
    ADD CONSTRAINT parameter_definitions_machine_type_id_fkey FOREIGN KEY (machine_type_id) REFERENCES public.machine_types(id);


--
-- Name: role_permissions role_permissions_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES public.permissions(id);


--
-- Name: role_permissions role_permissions_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id);


--
-- Name: sites sites_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.sites
    ADD CONSTRAINT sites_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);


--
-- Name: system_settings system_settings_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.system_settings
    ADD CONSTRAINT system_settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);


--
-- Name: units units_dimension_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_dimension_id_fkey FOREIGN KEY (dimension_id) REFERENCES public.unit_dimensions(id);


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id);


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: user_sessions user_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: users users_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);


--
-- Name: work_orders work_orders_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id);


--
-- Name: work_orders work_orders_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: mpmp
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.maintenance_requests(id);


--
-- PostgreSQL database dump complete
--


INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('5082d32c-6bbe-4183-8cf0-1bd50cc5a656', 'MASS', '2026-12-01 04:19:24.416281+00', '2026-12-01 04:19:24.416287+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('bf2c65e0-00a5-48eb-a259-85123964c661', 'ENERGY', '2026-12-01 04:19:24.423018+00', '2026-12-01 04:19:24.423022+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('c37e2285-7668-4af6-b067-476556ab858f', 'SPECIFIC_ENERGY', '2026-12-01 04:19:24.426847+00', '2026-12-01 04:19:24.426849+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('363b6d37-82ac-42b8-8ab2-705c2f6cfd58', 'TEMPERATURE', '2026-12-01 04:19:24.429288+00', '2026-12-01 04:19:24.429291+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('609668e2-03ba-4d38-a462-1c8fbadf29bb', 'PRESSURE_GAUGE', '2026-12-01 04:19:24.431389+00', '2026-12-01 04:19:24.431391+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('165c9e15-5f4f-4701-a5f4-86dd3b2d8d6a', 'PRESSURE_ABS', '2026-12-01 04:19:24.433566+00', '2026-12-01 04:19:24.433569+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('78f4aa64-9be7-48ce-bd9d-8bb6066932df', 'TIME', '2026-12-01 04:19:24.435878+00', '2026-12-01 04:19:24.435881+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('85cfcd81-6ed6-421c-84ce-95748af41bd7', 'PERCENT', '2026-12-01 04:19:24.438017+00', '2026-12-01 04:19:24.438019+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('f143db8a-67db-4dc8-8827-86b26e4d1d47', 'FRACTION', '2026-12-01 04:19:24.439996+00', '2026-12-01 04:19:24.439999+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('d4bdc5fc-65e7-4ffe-9fdd-45b56f6fa3a2', 'CONCENTRATION', '2026-12-01 04:19:24.442099+00', '2026-12-01 04:19:24.442101+00', NULL, NULL);
INSERT INTO public.unit_dimensions (id, code, created_at, updated_at, created_by, updated_by) VALUES ('4369cb14-252c-4ccd-9a7e-de44f04f2ca6', 'NONE', '2026-12-01 04:19:24.44413+00', '2026-12-01 04:19:24.444134+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('28848810-ff42-4713-8bd1-3cc52cb4ee2f', '5082d32c-6bbe-4183-8cf0-1bd50cc5a656', 'kg', 'Kilogram', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.419861+00', '2026-12-01 04:19:24.419865+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('47997f07-434b-44ac-a432-8069061f2aa3', '5082d32c-6bbe-4183-8cf0-1bd50cc5a656', 't', 'Tonne', 1000.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.421955+00', '2026-12-01 04:19:24.421958+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('10d61151-2ffa-476d-89a1-4534ee8fb23b', 'bf2c65e0-00a5-48eb-a259-85123964c661', 'MJ', 'Megajoule', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.424068+00', '2026-12-01 04:19:24.42407+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('ddfcf567-765e-477e-b3c0-3f04a76d3dae', 'bf2c65e0-00a5-48eb-a259-85123964c661', 'GJ', 'Gigajoule', 1000.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.425058+00', '2026-12-01 04:19:24.42506+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('f0b40e8a-fbb8-4f9a-9060-af3789aa0d01', 'bf2c65e0-00a5-48eb-a259-85123964c661', 'kcal', 'Kilocalorie', 0.0041868000, 0.0000000000, false, '2026-12-01 04:19:24.425972+00', '2026-12-01 04:19:24.425974+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('ba578ce5-9585-4b0d-acc5-3e7347adec0d', 'c37e2285-7668-4af6-b067-476556ab858f', 'MJ_PER_KG', 'MJ/kg', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.427793+00', '2026-12-01 04:19:24.427795+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('0bb5ebbf-0d97-48e6-95d1-5c7fa6e5dac5', '363b6d37-82ac-42b8-8ab2-705c2f6cfd58', 'degC', 'Degree Celsius', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.430375+00', '2026-12-01 04:19:24.430378+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('02b63101-73b6-4a93-8fd6-478a062dcc25', '609668e2-03ba-4d38-a462-1c8fbadf29bb', 'bar_g', 'Bar gauge', 1.0000000000, 0.0000000000, true, '2026-12-01 04:19:24.432551+00', '2026-12-01 04:19:24.432554+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('31f90fe6-4c16-4aaf-a602-5f497f64d4f0', '165c9e15-5f4f-4701-a5f4-86dd3b2d8d6a', 'bar_a', 'Bar absolute', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.434576+00', '2026-12-01 04:19:24.434578+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('ac3b9c0e-b614-41bd-b097-e0f357d794f8', '78f4aa64-9be7-48ce-bd9d-8bb6066932df', 'h', 'Hour', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.436968+00', '2026-12-01 04:19:24.436971+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('5a28f8d4-8947-47f3-ad64-9d029e1ae08b', '85cfcd81-6ed6-421c-84ce-95748af41bd7', 'pct', 'Percent', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.439078+00', '2026-12-01 04:19:24.439081+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('116d534e-ca27-45ac-a750-f385ffdb8f6d', 'f143db8a-67db-4dc8-8827-86b26e4d1d47', 'frac', 'Fraction', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.44114+00', '2026-12-01 04:19:24.441143+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('e2ea505d-728b-4940-a69b-fb42dae2aa2f', 'd4bdc5fc-65e7-4ffe-9fdd-45b56f6fa3a2', 'ppm', 'ppm', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.443121+00', '2026-12-01 04:19:24.443124+00', NULL, NULL);
INSERT INTO public.units (id, dimension_id, code, name, factor_to_base, offset_to_base, is_gauge, created_at, updated_at, created_by, updated_by) VALUES ('7b91f259-862b-4621-afb0-28883856b065', '4369cb14-252c-4ccd-9a7e-de44f04f2ca6', 'none', 'None', 1.0000000000, 0.0000000000, false, '2026-12-01 04:19:24.445098+00', '2026-12-01 04:19:24.4451+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('5e3ca073-a909-43a1-a1ab-98131c383cb6', 'organization.read', 'organization', 'read', '2026-12-01 04:19:24.271436+00', '2026-12-01 04:19:24.271444+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('bcd339b5-b180-4c27-9a16-7e3c4707c156', 'organization.write', 'organization', 'write', '2026-12-01 04:19:24.274625+00', '2026-12-01 04:19:24.274634+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('c4d7ac1c-d4c4-4561-b196-4be9d7de8289', 'organization.delete', 'organization', 'delete', '2026-12-01 04:19:24.276582+00', '2026-12-01 04:19:24.276587+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('0d8b7050-72af-454f-9abb-88a5fb599106', 'site.read', 'site', 'read', '2026-12-01 04:19:24.278417+00', '2026-12-01 04:19:24.278421+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('a2cab1de-9c20-423a-b378-390143891390', 'site.write', 'site', 'write', '2026-12-01 04:19:24.280075+00', '2026-12-01 04:19:24.280079+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('969f6193-7d7e-482d-9362-2b36f2de6899', 'site.delete', 'site', 'delete', '2026-12-01 04:19:24.281643+00', '2026-12-01 04:19:24.281647+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('1978ce3a-85b1-451c-8824-c1c3770402ac', 'area.read', 'area', 'read', '2026-12-01 04:19:24.283012+00', '2026-12-01 04:19:24.283015+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('b0a9da4a-f823-4639-9d0c-25362df900ea', 'area.write', 'area', 'write', '2026-12-01 04:19:24.284496+00', '2026-12-01 04:19:24.2845+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('be52544d-e464-4938-8d14-e408e9cdd758', 'area.delete', 'area', 'delete', '2026-12-01 04:19:24.285899+00', '2026-12-01 04:19:24.285902+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('b2fff058-4bdd-451a-8489-98b3b6698a2d', 'machine.read', 'machine', 'read', '2026-12-01 04:19:24.287088+00', '2026-12-01 04:19:24.287091+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('5a1e2dbc-8488-46f4-9de9-6f71912e8a9c', 'machine.write', 'machine', 'write', '2026-12-01 04:19:24.288049+00', '2026-12-01 04:19:24.288052+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('b3b422be-b648-45f0-bbb7-6525c37b11db', 'machine.delete', 'machine', 'delete', '2026-12-01 04:19:24.289048+00', '2026-12-01 04:19:24.289051+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('674d6138-1e1a-4f45-9a75-a9dde2d3aba6', 'machine_type.read', 'machine_type', 'read', '2026-12-01 04:19:24.289957+00', '2026-12-01 04:19:24.28996+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('587df813-5972-4a24-907b-496b91f5e8f4', 'machine_type.write', 'machine_type', 'write', '2026-12-01 04:19:24.290847+00', '2026-12-01 04:19:24.290849+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('6857b167-0cd4-4d22-9774-69d63101a486', 'machine_type.delete', 'machine_type', 'delete', '2026-12-01 04:19:24.291689+00', '2026-12-01 04:19:24.291691+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('d1d7b036-33e9-48d2-a8f1-4d1310fdc173', 'parameter.read', 'parameter', 'read', '2026-12-01 04:19:24.292713+00', '2026-12-01 04:19:24.292715+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('3612220f-eb53-4649-8a8c-77bc7fd0d88d', 'parameter.write', 'parameter', 'write', '2026-12-01 04:19:24.293651+00', '2026-12-01 04:19:24.293653+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('06d1fbe2-5405-42ea-b35b-380f55158811', 'parameter.delete', 'parameter', 'delete', '2026-12-01 04:19:24.294545+00', '2026-12-01 04:19:24.294547+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('a6f97822-41f9-406d-83d5-74bf8d12e667', 'measurement.read', 'measurement', 'read', '2026-12-01 04:19:24.295615+00', '2026-12-01 04:19:24.295618+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('d00e4a71-14f7-411b-adac-9c46cfab6000', 'measurement.write', 'measurement', 'write', '2026-12-01 04:19:24.296491+00', '2026-12-01 04:19:24.296493+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('1df399a8-e61c-47e5-ae7b-e28582293168', 'measurement.delete', 'measurement', 'delete', '2026-12-01 04:19:24.29754+00', '2026-12-01 04:19:24.297543+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('9a2a0f5f-3f9b-47d3-904f-768e9cd1ad74', 'calculation.read', 'calculation', 'read', '2026-12-01 04:19:24.298632+00', '2026-12-01 04:19:24.298635+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('fa2695d9-92ea-4c47-83f9-c1195918fe91', 'calculation.write', 'calculation', 'write', '2026-12-01 04:19:24.29975+00', '2026-12-01 04:19:24.299753+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('af4c34b0-36ae-40ae-9143-e9d26b9568c7', 'calculation.delete', 'calculation', 'delete', '2026-12-01 04:19:24.300797+00', '2026-12-01 04:19:24.3008+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('cbb345ec-8c68-4f34-82c0-eb58fa386f42', 'user.read', 'user', 'read', '2026-12-01 04:19:24.301887+00', '2026-12-01 04:19:24.301891+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('87f57da4-e887-477d-acd6-c8c4dac9500a', 'user.write', 'user', 'write', '2026-12-01 04:19:24.302791+00', '2026-12-01 04:19:24.302793+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('910ef367-6a51-4e03-99c6-61069f4c59ab', 'user.delete', 'user', 'delete', '2026-12-01 04:19:24.303811+00', '2026-12-01 04:19:24.303813+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('c334b301-25cb-407f-ba40-c8442d9b2ffa', 'role.read', 'role', 'read', '2026-12-01 04:19:24.30476+00', '2026-12-01 04:19:24.304762+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('2dc35b3d-af9e-4a92-9342-c7754a2ff8e4', 'role.write', 'role', 'write', '2026-12-01 04:19:24.305677+00', '2026-12-01 04:19:24.305679+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('8e83dd07-3aad-4cdd-a33c-6a6a5e4015db', 'role.delete', 'role', 'delete', '2026-12-01 04:19:24.30672+00', '2026-12-01 04:19:24.306723+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('93cc0119-d277-4d94-a415-e5d9b2639deb', 'audit.read', 'audit', 'read', '2026-12-01 04:19:24.307804+00', '2026-12-01 04:19:24.307806+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('80bbaa25-65bd-4ae1-a5d0-1c508faa21bd', 'audit.write', 'audit', 'write', '2026-12-01 04:19:24.308858+00', '2026-12-01 04:19:24.308861+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('d8ee22be-d7b0-4e5d-8d78-20687f2d725f', 'audit.delete', 'audit', 'delete', '2026-12-01 04:19:24.309919+00', '2026-12-01 04:19:24.309922+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('81318741-4448-4978-beea-b3b3909d4299', 'settings.read', 'settings', 'read', '2026-12-01 04:19:24.31098+00', '2026-12-01 04:19:24.310983+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('c9fe346b-7d98-458b-ab13-35682d3b630c', 'settings.write', 'settings', 'write', '2026-12-01 04:19:24.311984+00', '2026-12-01 04:19:24.311987+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('e163f25a-55cc-43a7-a3eb-c60e7db93e76', 'settings.delete', 'settings', 'delete', '2026-12-01 04:19:24.313031+00', '2026-12-01 04:19:24.313033+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('920f21f1-8731-4b4e-a382-adf4b53fac83', 'dashboard.read', 'dashboard', 'read', '2026-12-01 04:19:24.314082+00', '2026-12-01 04:19:24.314084+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('ed1db380-e1b2-460b-9005-5fc057b27f60', 'dashboard.write', 'dashboard', 'write', '2026-12-01 04:19:24.315243+00', '2026-12-01 04:19:24.315246+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('87bdbffb-953b-458e-b501-141151064be6', 'dashboard.delete', 'dashboard', 'delete', '2026-12-01 04:19:24.316777+00', '2026-12-01 04:19:24.31678+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('3fe493bc-dcf0-4bfa-9548-b7b2c2675808', 'unit.read', 'unit', 'read', '2026-12-01 04:19:24.319985+00', '2026-12-01 04:19:24.319989+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('23fb79f9-0476-4a28-9e1f-42b251a0ba40', 'unit.write', 'unit', 'write', '2026-12-01 04:19:24.321616+00', '2026-12-01 04:19:24.321619+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('77d038bf-26f5-4e79-b3da-d804daff8b0d', 'unit.delete', 'unit', 'delete', '2026-12-01 04:19:24.322951+00', '2026-12-01 04:19:24.322954+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('c2b5eac6-719e-4d04-9483-83ad25ab2671', 'alert.read', 'alert', 'read', '2026-12-01 04:30:30.282722+00', '2026-12-01 04:30:30.282729+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('aba81a79-7b0a-4937-bc55-1c0bae1a4d9c', 'alert.write', 'alert', 'write', '2026-12-01 04:30:30.285264+00', '2026-12-01 04:30:30.285272+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('d9508df4-e730-4bcb-8f26-75e5069b9702', 'alert.delete', 'alert', 'delete', '2026-12-01 04:30:30.287249+00', '2026-12-01 04:30:30.287254+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('364fdebf-62ee-46b7-a35d-0265fb019ec2', 'maintenance.read', 'maintenance', 'read', '2026-12-01 04:30:30.28914+00', '2026-12-01 04:30:30.289145+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('2e323212-42ac-4c77-8e8e-639375c1fdf5', 'maintenance.write', 'maintenance', 'write', '2026-12-01 04:30:30.290977+00', '2026-12-01 04:30:30.290982+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('ebf76fff-2e64-4040-b5bf-b2b2d38b2410', 'maintenance.delete', 'maintenance', 'delete', '2026-12-01 04:30:30.292802+00', '2026-12-01 04:30:30.292806+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('db8d8125-bc78-4207-9557-487ea2fd26b1', 'import.read', 'import', 'read', '2026-12-01 04:30:30.294632+00', '2026-12-01 04:30:30.294636+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('f519acdd-fb27-4ad5-b861-d06fe373bc61', 'import.write', 'import', 'write', '2026-12-01 04:30:30.296493+00', '2026-12-01 04:30:30.296497+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('519990a1-c9ed-40bd-8cf2-a918f9759e87', 'import.delete', 'import', 'delete', '2026-12-01 04:30:30.298335+00', '2026-12-01 04:30:30.298339+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('57353d75-aff7-4174-be9a-4f39f161d366', 'report.read', 'report', 'read', '2026-12-01 04:30:30.300071+00', '2026-12-01 04:30:30.300075+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('357d0123-e00b-4070-8e11-69d80140da4e', 'report.write', 'report', 'write', '2026-12-01 04:30:30.302018+00', '2026-12-01 04:30:30.302022+00', NULL, NULL);
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES ('3f52d039-becd-4c0a-9937-fa0bdfc758ea', 'report.delete', 'report', 'delete', '2026-12-01 04:30:30.303776+00', '2026-12-01 04:30:30.303782+00', NULL, NULL);
INSERT INTO public.roles (id, code, name, description, created_at, updated_at, created_by, updated_by) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'SUPER_ADMIN', 'Super Admin', NULL, '2026-12-01 04:19:24.326381+00', '2026-12-01 04:19:24.326384+00', NULL, NULL);
INSERT INTO public.roles (id, code, name, description, created_at, updated_at, created_by, updated_by) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'ORG_ADMIN', 'Org Admin', NULL, '2026-12-01 04:19:24.327808+00', '2026-12-01 04:19:24.327811+00', NULL, NULL);
INSERT INTO public.roles (id, code, name, description, created_at, updated_at, created_by, updated_by) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'ENGINEER', 'Engineer', NULL, '2026-12-01 04:19:24.329075+00', '2026-12-01 04:19:24.329078+00', NULL, NULL);
INSERT INTO public.roles (id, code, name, description, created_at, updated_at, created_by, updated_by) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'OPERATOR', 'Operator', NULL, '2026-12-01 04:19:24.330368+00', '2026-12-01 04:19:24.330371+00', NULL, NULL);
INSERT INTO public.roles (id, code, name, description, created_at, updated_at, created_by, updated_by) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'MAINTENANCE', 'Maintenance', NULL, '2026-12-01 04:19:24.331502+00', '2026-12-01 04:19:24.331505+00', NULL, NULL);
INSERT INTO public.roles (id, code, name, description, created_at, updated_at, created_by, updated_by) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'VIEWER', 'Viewer', NULL, '2026-12-01 04:19:24.332806+00', '2026-12-01 04:19:24.332808+00', NULL, NULL);
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '5e3ca073-a909-43a1-a1ab-98131c383cb6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'bcd339b5-b180-4c27-9a16-7e3c4707c156');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'c4d7ac1c-d4c4-4561-b196-4be9d7de8289');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '0d8b7050-72af-454f-9abb-88a5fb599106');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a2cab1de-9c20-423a-b378-390143891390');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '969f6193-7d7e-482d-9362-2b36f2de6899');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '1978ce3a-85b1-451c-8824-c1c3770402ac');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'b0a9da4a-f823-4639-9d0c-25362df900ea');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'be52544d-e464-4938-8d14-e408e9cdd758');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'b2fff058-4bdd-451a-8489-98b3b6698a2d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '5a1e2dbc-8488-46f4-9de9-6f71912e8a9c');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'b3b422be-b648-45f0-bbb7-6525c37b11db');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '674d6138-1e1a-4f45-9a75-a9dde2d3aba6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '587df813-5972-4a24-907b-496b91f5e8f4');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '6857b167-0cd4-4d22-9774-69d63101a486');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'd1d7b036-33e9-48d2-a8f1-4d1310fdc173');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '3612220f-eb53-4649-8a8c-77bc7fd0d88d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '06d1fbe2-5405-42ea-b35b-380f55158811');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a6f97822-41f9-406d-83d5-74bf8d12e667');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'd00e4a71-14f7-411b-adac-9c46cfab6000');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '1df399a8-e61c-47e5-ae7b-e28582293168');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '9a2a0f5f-3f9b-47d3-904f-768e9cd1ad74');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'fa2695d9-92ea-4c47-83f9-c1195918fe91');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'af4c34b0-36ae-40ae-9143-e9d26b9568c7');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'cbb345ec-8c68-4f34-82c0-eb58fa386f42');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '87f57da4-e887-477d-acd6-c8c4dac9500a');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '910ef367-6a51-4e03-99c6-61069f4c59ab');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'c334b301-25cb-407f-ba40-c8442d9b2ffa');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '2dc35b3d-af9e-4a92-9342-c7754a2ff8e4');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '8e83dd07-3aad-4cdd-a33c-6a6a5e4015db');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '93cc0119-d277-4d94-a415-e5d9b2639deb');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '80bbaa25-65bd-4ae1-a5d0-1c508faa21bd');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'd8ee22be-d7b0-4e5d-8d78-20687f2d725f');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '81318741-4448-4978-beea-b3b3909d4299');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'c9fe346b-7d98-458b-ab13-35682d3b630c');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e163f25a-55cc-43a7-a3eb-c60e7db93e76');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '920f21f1-8731-4b4e-a382-adf4b53fac83');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'ed1db380-e1b2-460b-9005-5fc057b27f60');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '87bdbffb-953b-458e-b501-141151064be6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '3fe493bc-dcf0-4bfa-9548-b7b2c2675808');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '23fb79f9-0476-4a28-9e1f-42b251a0ba40');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '77d038bf-26f5-4e79-b3da-d804daff8b0d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '5e3ca073-a909-43a1-a1ab-98131c383cb6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'bcd339b5-b180-4c27-9a16-7e3c4707c156');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'c4d7ac1c-d4c4-4561-b196-4be9d7de8289');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '0d8b7050-72af-454f-9abb-88a5fb599106');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a2cab1de-9c20-423a-b378-390143891390');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '969f6193-7d7e-482d-9362-2b36f2de6899');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '1978ce3a-85b1-451c-8824-c1c3770402ac');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'b0a9da4a-f823-4639-9d0c-25362df900ea');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'be52544d-e464-4938-8d14-e408e9cdd758');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'b2fff058-4bdd-451a-8489-98b3b6698a2d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '5a1e2dbc-8488-46f4-9de9-6f71912e8a9c');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'b3b422be-b648-45f0-bbb7-6525c37b11db');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '674d6138-1e1a-4f45-9a75-a9dde2d3aba6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '587df813-5972-4a24-907b-496b91f5e8f4');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '6857b167-0cd4-4d22-9774-69d63101a486');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'd1d7b036-33e9-48d2-a8f1-4d1310fdc173');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '3612220f-eb53-4649-8a8c-77bc7fd0d88d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '06d1fbe2-5405-42ea-b35b-380f55158811');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a6f97822-41f9-406d-83d5-74bf8d12e667');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'd00e4a71-14f7-411b-adac-9c46cfab6000');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '1df399a8-e61c-47e5-ae7b-e28582293168');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '9a2a0f5f-3f9b-47d3-904f-768e9cd1ad74');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'fa2695d9-92ea-4c47-83f9-c1195918fe91');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'af4c34b0-36ae-40ae-9143-e9d26b9568c7');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'cbb345ec-8c68-4f34-82c0-eb58fa386f42');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '87f57da4-e887-477d-acd6-c8c4dac9500a');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '910ef367-6a51-4e03-99c6-61069f4c59ab');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'c334b301-25cb-407f-ba40-c8442d9b2ffa');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '2dc35b3d-af9e-4a92-9342-c7754a2ff8e4');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '8e83dd07-3aad-4cdd-a33c-6a6a5e4015db');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '93cc0119-d277-4d94-a415-e5d9b2639deb');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '80bbaa25-65bd-4ae1-a5d0-1c508faa21bd');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'd8ee22be-d7b0-4e5d-8d78-20687f2d725f');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '81318741-4448-4978-beea-b3b3909d4299');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'c9fe346b-7d98-458b-ab13-35682d3b630c');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e163f25a-55cc-43a7-a3eb-c60e7db93e76');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '920f21f1-8731-4b4e-a382-adf4b53fac83');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'ed1db380-e1b2-460b-9005-5fc057b27f60');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '87bdbffb-953b-458e-b501-141151064be6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '3fe493bc-dcf0-4bfa-9548-b7b2c2675808');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '23fb79f9-0476-4a28-9e1f-42b251a0ba40');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '77d038bf-26f5-4e79-b3da-d804daff8b0d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '5e3ca073-a909-43a1-a1ab-98131c383cb6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '0d8b7050-72af-454f-9abb-88a5fb599106');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '1978ce3a-85b1-451c-8824-c1c3770402ac');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'b0a9da4a-f823-4639-9d0c-25362df900ea');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'b2fff058-4bdd-451a-8489-98b3b6698a2d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '5a1e2dbc-8488-46f4-9de9-6f71912e8a9c');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '674d6138-1e1a-4f45-9a75-a9dde2d3aba6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'd1d7b036-33e9-48d2-a8f1-4d1310fdc173');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '3612220f-eb53-4649-8a8c-77bc7fd0d88d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'a6f97822-41f9-406d-83d5-74bf8d12e667');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'd00e4a71-14f7-411b-adac-9c46cfab6000');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '9a2a0f5f-3f9b-47d3-904f-768e9cd1ad74');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'fa2695d9-92ea-4c47-83f9-c1195918fe91');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '93cc0119-d277-4d94-a415-e5d9b2639deb');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '81318741-4448-4978-beea-b3b3909d4299');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '920f21f1-8731-4b4e-a382-adf4b53fac83');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '3fe493bc-dcf0-4bfa-9548-b7b2c2675808');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '5e3ca073-a909-43a1-a1ab-98131c383cb6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '0d8b7050-72af-454f-9abb-88a5fb599106');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '1978ce3a-85b1-451c-8824-c1c3770402ac');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'b2fff058-4bdd-451a-8489-98b3b6698a2d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '674d6138-1e1a-4f45-9a75-a9dde2d3aba6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'd1d7b036-33e9-48d2-a8f1-4d1310fdc173');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'a6f97822-41f9-406d-83d5-74bf8d12e667');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'd00e4a71-14f7-411b-adac-9c46cfab6000');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '9a2a0f5f-3f9b-47d3-904f-768e9cd1ad74');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '920f21f1-8731-4b4e-a382-adf4b53fac83');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '3fe493bc-dcf0-4bfa-9548-b7b2c2675808');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '5e3ca073-a909-43a1-a1ab-98131c383cb6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '0d8b7050-72af-454f-9abb-88a5fb599106');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '1978ce3a-85b1-451c-8824-c1c3770402ac');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'b2fff058-4bdd-451a-8489-98b3b6698a2d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '674d6138-1e1a-4f45-9a75-a9dde2d3aba6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'd1d7b036-33e9-48d2-a8f1-4d1310fdc173');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'a6f97822-41f9-406d-83d5-74bf8d12e667');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '9a2a0f5f-3f9b-47d3-904f-768e9cd1ad74');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '920f21f1-8731-4b4e-a382-adf4b53fac83');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '3fe493bc-dcf0-4bfa-9548-b7b2c2675808');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '5e3ca073-a909-43a1-a1ab-98131c383cb6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '0d8b7050-72af-454f-9abb-88a5fb599106');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '1978ce3a-85b1-451c-8824-c1c3770402ac');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'b2fff058-4bdd-451a-8489-98b3b6698a2d');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '674d6138-1e1a-4f45-9a75-a9dde2d3aba6');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'd1d7b036-33e9-48d2-a8f1-4d1310fdc173');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'a6f97822-41f9-406d-83d5-74bf8d12e667');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '9a2a0f5f-3f9b-47d3-904f-768e9cd1ad74');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '920f21f1-8731-4b4e-a382-adf4b53fac83');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '3fe493bc-dcf0-4bfa-9548-b7b2c2675808');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'c2b5eac6-719e-4d04-9483-83ad25ab2671');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'aba81a79-7b0a-4937-bc55-1c0bae1a4d9c');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'd9508df4-e730-4bcb-8f26-75e5069b9702');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '364fdebf-62ee-46b7-a35d-0265fb019ec2');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '2e323212-42ac-4c77-8e8e-639375c1fdf5');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'ebf76fff-2e64-4040-b5bf-b2b2d38b2410');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'db8d8125-bc78-4207-9557-487ea2fd26b1');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'f519acdd-fb27-4ad5-b861-d06fe373bc61');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '519990a1-c9ed-40bd-8cf2-a918f9759e87');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '57353d75-aff7-4174-be9a-4f39f161d366');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '357d0123-e00b-4070-8e11-69d80140da4e');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('8b3c059c-39ac-436d-9ae6-34a68101e594', '3f52d039-becd-4c0a-9937-fa0bdfc758ea');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'c2b5eac6-719e-4d04-9483-83ad25ab2671');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'aba81a79-7b0a-4937-bc55-1c0bae1a4d9c');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'd9508df4-e730-4bcb-8f26-75e5069b9702');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '364fdebf-62ee-46b7-a35d-0265fb019ec2');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '2e323212-42ac-4c77-8e8e-639375c1fdf5');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'ebf76fff-2e64-4040-b5bf-b2b2d38b2410');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'db8d8125-bc78-4207-9557-487ea2fd26b1');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'f519acdd-fb27-4ad5-b861-d06fe373bc61');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '519990a1-c9ed-40bd-8cf2-a918f9759e87');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '57353d75-aff7-4174-be9a-4f39f161d366');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '357d0123-e00b-4070-8e11-69d80140da4e');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '3f52d039-becd-4c0a-9937-fa0bdfc758ea');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'c2b5eac6-719e-4d04-9483-83ad25ab2671');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '364fdebf-62ee-46b7-a35d-0265fb019ec2');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '2e323212-42ac-4c77-8e8e-639375c1fdf5');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'db8d8125-bc78-4207-9557-487ea2fd26b1');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', 'f519acdd-fb27-4ad5-b861-d06fe373bc61');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('170f77bb-3f61-475b-b385-a7950331f22e', '57353d75-aff7-4174-be9a-4f39f161d366');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'c2b5eac6-719e-4d04-9483-83ad25ab2671');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '364fdebf-62ee-46b7-a35d-0265fb019ec2');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '2e323212-42ac-4c77-8e8e-639375c1fdf5');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'db8d8125-bc78-4207-9557-487ea2fd26b1');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'f519acdd-fb27-4ad5-b861-d06fe373bc61');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('3e07c030-3be2-41db-bfc3-3903227acc2e', '57353d75-aff7-4174-be9a-4f39f161d366');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'c2b5eac6-719e-4d04-9483-83ad25ab2671');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '364fdebf-62ee-46b7-a35d-0265fb019ec2');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '2e323212-42ac-4c77-8e8e-639375c1fdf5');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '57353d75-aff7-4174-be9a-4f39f161d366');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'c2b5eac6-719e-4d04-9483-83ad25ab2671');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '364fdebf-62ee-46b7-a35d-0265fb019ec2');
INSERT INTO public.role_permissions (role_id, permission_id) VALUES ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '57353d75-aff7-4174-be9a-4f39f161d366');
INSERT INTO public.organizations (id, name, code, status, created_at, updated_at, created_by, updated_by, is_active, deleted_at) VALUES ('c17227f3-e1b1-4904-858d-323f8f3d6ed0', 'Demo Organization', 'DEMO-ORG', 'ACTIVE', '2026-12-01 04:19:24.48174+00', '2026-12-01 04:19:24.481743+00', NULL, NULL, true, NULL);
INSERT INTO public.sites (id, organization_id, name, code, status, created_at, updated_at, created_by, updated_by, is_active, deleted_at) VALUES ('0520a550-8b8f-4c16-afd4-9ba9a8ef2ea5', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', 'Demo Plant', 'DEMO-SITE', 'ACTIVE', '2026-12-01 04:19:24.485197+00', '2026-12-01 04:19:24.485202+00', NULL, NULL, true, NULL);
INSERT INTO public.areas (id, site_id, parent_id, name, code, path, status, created_at, updated_at, created_by, updated_by, is_active, deleted_at) VALUES ('c5dbccd7-7f12-4e3e-97ae-3193d913230d', '0520a550-8b8f-4c16-afd4-9ba9a8ef2ea5', NULL, 'Boiler House', 'BOILER-AREA', NULL, 'ACTIVE', '2026-12-01 04:19:24.48869+00', '2026-12-01 04:19:24.488693+00', NULL, NULL, true, NULL);
INSERT INTO public.machine_types (id, code, name, calc_module_key, created_at, updated_at, created_by, updated_by) VALUES ('ca14cc6a-927f-406e-af85-8fa50b494046', 'BOILER', 'Boiler', 'boiler_v1', '2026-12-01 04:19:24.447846+00', '2026-12-01 04:19:24.447849+00', NULL, NULL);
INSERT INTO public.machine_types (id, code, name, calc_module_key, created_at, updated_at, created_by, updated_by) VALUES ('d98af5df-ba01-440a-8863-0901511da172', 'CHILLER', 'Chiller', NULL, '2026-12-01 04:19:24.449365+00', '2026-12-01 04:19:24.449367+00', NULL, NULL);
INSERT INTO public.machine_types (id, code, name, calc_module_key, created_at, updated_at, created_by, updated_by) VALUES ('91acdcc3-ab71-41c8-af4b-29e15f37fbe2', 'COMPRESSOR', 'Compressor', NULL, '2026-12-01 04:19:24.450445+00', '2026-12-01 04:19:24.450447+00', NULL, NULL);
INSERT INTO public.machine_types (id, code, name, calc_module_key, created_at, updated_at, created_by, updated_by) VALUES ('7ead74f3-d282-4dd5-9ddb-2befa894abeb', 'PUMP', 'Pump', NULL, '2026-12-01 04:19:24.451324+00', '2026-12-01 04:19:24.451326+00', NULL, NULL);
INSERT INTO public.machine_types (id, code, name, calc_module_key, created_at, updated_at, created_by, updated_by) VALUES ('854761c9-50e1-440e-87e6-56451d0f1cbd', 'GENERATOR', 'Generator', NULL, '2026-12-01 04:19:24.452352+00', '2026-12-01 04:19:24.452355+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('16e4865f-0c89-4907-ba25-7756f58059bf', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'operating_hours', 'Operating Hours', 'GENERAL', 'ac3b9c0e-b614-41bd-b097-e0f357d794f8', 'MANUAL', true, 0.000000, 24.000000, 0.000000, 24.000000, '2026-12-01 04:19:24.456245+00', '2026-12-01 04:19:24.456248+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('bf069c41-1a03-49c0-9211-62b2bc0375fc', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'fuel_type', 'Fuel Type', 'FUEL', '7b91f259-862b-4621-afb0-28883856b065', 'MANUAL', true, NULL, NULL, NULL, NULL, '2026-12-01 04:19:24.45812+00', '2026-12-01 04:19:24.458123+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('5fbf7183-d299-4661-a83d-c52624dfc8a3', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'fuel_consumption', 'Fuel Consumption', 'FUEL', '28848810-ff42-4713-8bd1-3cc52cb4ee2f', 'MANUAL', true, 0.000000, NULL, 0.000000, NULL, '2026-12-01 04:19:24.459596+00', '2026-12-01 04:19:24.459599+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('3ded3073-3fd9-4c8e-990d-3c38f1dc4c64', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'fuel_heating_value', 'Fuel Heating Value (NCV)', 'FUEL', 'ba578ce5-9585-4b0d-acc5-3e7347adec0d', 'MANUAL', true, 0.000000, NULL, 0.000000, NULL, '2026-12-01 04:19:24.461096+00', '2026-12-01 04:19:24.461099+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('f0cab591-2773-403f-9dc8-d9500760a766', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'steam_production', 'Steam Production', 'STEAM', '47997f07-434b-44ac-a432-8069061f2aa3', 'MANUAL', true, 0.000000, NULL, 0.000000, NULL, '2026-12-01 04:19:24.462504+00', '2026-12-01 04:19:24.462506+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('b223dd6e-adb1-48bb-a0fc-259a129bfa96', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'steam_pressure', 'Steam Pressure', 'STEAM', '02b63101-73b6-4a93-8fd6-478a062dcc25', 'MANUAL', true, 0.000000, NULL, 0.000000, NULL, '2026-12-01 04:19:24.463927+00', '2026-12-01 04:19:24.46393+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('ec367604-e3a5-44f6-b872-2e7a96525960', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'feedwater_temperature', 'Feedwater Temperature', 'STEAM', '0bb5ebbf-0d97-48e6-95d1-5c7fa6e5dac5', 'MANUAL', true, 0.000000, 250.000000, 0.000000, 250.000000, '2026-12-01 04:19:24.465232+00', '2026-12-01 04:19:24.465235+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('fcf52eb3-1f23-4b76-8326-2bbf1b0ed4eb', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'steam_temperature', 'Steam Temperature', 'STEAM', '0bb5ebbf-0d97-48e6-95d1-5c7fa6e5dac5', 'MANUAL', false, 0.000000, 700.000000, 0.000000, 700.000000, '2026-12-01 04:19:24.467031+00', '2026-12-01 04:19:24.467034+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('dae460cf-9015-44df-852c-5579018c0b8e', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'feedwater_flow', 'Feedwater Flow', 'STEAM', '47997f07-434b-44ac-a432-8069061f2aa3', 'MANUAL', false, 0.000000, NULL, 0.000000, NULL, '2026-12-01 04:19:24.468432+00', '2026-12-01 04:19:24.468435+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('ca1ab087-d3b9-4528-805f-6d38e598ad1b', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'steam_dryness_fraction', 'Steam Dryness Fraction', 'STEAM', '116d534e-ca27-45ac-a750-f385ffdb8f6d', 'MANUAL', false, 0.000000, 1.000000, 0.000000, 1.000000, '2026-12-01 04:19:24.469701+00', '2026-12-01 04:19:24.469704+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('911ff6e7-8e72-4a40-885a-12eaef544815', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'o2_flue_gas', 'O2 in Flue Gas', 'COMBUSTION', '5a28f8d4-8947-47f3-ad64-9d029e1ae08b', 'MANUAL', false, 1.000000, 12.000000, 0.000000, 21.000000, '2026-12-01 04:19:24.47122+00', '2026-12-01 04:19:24.471223+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('516ef75c-4ab9-43c5-93ac-51fe9c001600', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'stack_temperature', 'Stack Temperature', 'COMBUSTION', '0bb5ebbf-0d97-48e6-95d1-5c7fa6e5dac5', 'MANUAL', false, NULL, NULL, NULL, NULL, '2026-12-01 04:19:24.472551+00', '2026-12-01 04:19:24.472554+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('7bbe0385-0849-48aa-af92-cc45e4202c52', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'ambient_temperature', 'Ambient Temperature', 'COMBUSTION', '0bb5ebbf-0d97-48e6-95d1-5c7fa6e5dac5', 'MANUAL', false, NULL, NULL, NULL, NULL, '2026-12-01 04:19:24.473853+00', '2026-12-01 04:19:24.473856+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('8f9922ff-ca84-49b5-bce8-1e5161fa5ab5', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'co_flue_gas', 'CO in Flue Gas', 'COMBUSTION', 'e2ea505d-728b-4940-a69b-fb42dae2aa2f', 'MANUAL', false, 0.000000, 10000.000000, 0.000000, 10000.000000, '2026-12-01 04:19:24.475344+00', '2026-12-01 04:19:24.475347+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('d854a2c3-e88c-4fe4-9ed1-1bf054293ceb', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'operating_status', 'Operating Status', 'OPERATION', '7b91f259-862b-4621-afb0-28883856b065', 'MANUAL', true, NULL, NULL, NULL, NULL, '2026-12-01 04:19:24.476738+00', '2026-12-01 04:19:24.476741+00', NULL, NULL);
INSERT INTO public.parameter_definitions (id, machine_type_id, code, name, category, default_unit_id, input_method, is_required, soft_min, soft_max, hard_min, hard_max, created_at, updated_at, created_by, updated_by) VALUES ('f43bd4eb-84fb-4e1a-b5e1-67aff3d40303', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'load_percent', 'Load %', 'OPERATION', '5a28f8d4-8947-47f3-ad64-9d029e1ae08b', 'CALCULATED', false, 0.000000, 120.000000, 0.000000, 120.000000, '2026-12-01 04:19:24.478131+00', '2026-12-01 04:19:24.478134+00', NULL, NULL);
INSERT INTO public.machines (id, organization_id, site_id, area_id, machine_type_id, code, name, status, rated_capacity, rated_capacity_unit, is_demo, created_at, updated_at, created_by, updated_by, is_active, deleted_at) VALUES ('fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', '0520a550-8b8f-4c16-afd4-9ba9a8ef2ea5', 'c5dbccd7-7f12-4e3e-97ae-3193d913230d', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'BOILER-01', 'Boiler 1', 'ACTIVE', 10.0000, 't/h', false, '2026-12-01 04:19:24.495165+00', '2026-12-01 04:19:24.495168+00', NULL, NULL, true, NULL);
INSERT INTO public.machines (id, organization_id, site_id, area_id, machine_type_id, code, name, status, rated_capacity, rated_capacity_unit, is_demo, created_at, updated_at, created_by, updated_by, is_active, deleted_at) VALUES ('da4b7e3b-b454-4da6-acd9-d86443766edd', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', '0520a550-8b8f-4c16-afd4-9ba9a8ef2ea5', 'c5dbccd7-7f12-4e3e-97ae-3193d913230d', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'BOILER-02', 'Boiler 2', 'ACTIVE', 10.0000, 't/h', false, '2026-12-01 04:19:24.497832+00', '2026-12-01 04:19:24.497835+00', NULL, NULL, true, NULL);
INSERT INTO public.machines (id, organization_id, site_id, area_id, machine_type_id, code, name, status, rated_capacity, rated_capacity_unit, is_demo, created_at, updated_at, created_by, updated_by, is_active, deleted_at) VALUES ('f8b79b23-a58e-47e8-8235-5ee22940cc88', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', '0520a550-8b8f-4c16-afd4-9ba9a8ef2ea5', 'c5dbccd7-7f12-4e3e-97ae-3193d913230d', 'ca14cc6a-927f-406e-af85-8fa50b494046', 'BOILER-DEMO', 'Boiler DEMO (Trial - Not Real Operational Data)', 'ACTIVE', 10.0000, 't/h', true, '2026-12-01 04:22:34.187296+00', '2026-12-01 04:22:34.187302+00', NULL, NULL, true, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('8f6c29e3-3677-49c3-8551-0e14c58ba935', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', '16e4865f-0c89-4907-ba25-7756f58059bf', true, NULL, '2026-12-01 04:19:24.499338+00', '2026-12-01 04:19:24.499341+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('023f3c94-437e-4db6-89e0-40169a31b95f', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'bf069c41-1a03-49c0-9211-62b2bc0375fc', true, NULL, '2026-12-01 04:19:24.499348+00', '2026-12-01 04:19:24.499348+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('f25e2630-a5cb-43d1-8b1b-9ab8d33a9d42', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', '5fbf7183-d299-4661-a83d-c52624dfc8a3', true, NULL, '2026-12-01 04:19:24.499361+00', '2026-12-01 04:19:24.499362+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('b9d236b6-eafb-4f51-a66d-03a29336e1a1', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', '3ded3073-3fd9-4c8e-990d-3c38f1dc4c64', true, NULL, '2026-12-01 04:19:24.499366+00', '2026-12-01 04:19:24.499367+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('6c4e151d-428d-4419-988d-8995fcb7ea4c', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'f0cab591-2773-403f-9dc8-d9500760a766', true, NULL, '2026-12-01 04:19:24.499371+00', '2026-12-01 04:19:24.499372+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('65a9f78c-3ba6-4467-a008-517ae4fe790c', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'b223dd6e-adb1-48bb-a0fc-259a129bfa96', true, NULL, '2026-12-01 04:19:24.499376+00', '2026-12-01 04:19:24.499377+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('81276a04-04ee-4664-9a53-ddf714b8be64', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'ec367604-e3a5-44f6-b872-2e7a96525960', true, NULL, '2026-12-01 04:19:24.49938+00', '2026-12-01 04:19:24.49938+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('7524af0d-4a13-46f0-be51-e0ceb7967a0c', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'fcf52eb3-1f23-4b76-8326-2bbf1b0ed4eb', true, NULL, '2026-12-01 04:19:24.499384+00', '2026-12-01 04:19:24.499384+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('85448287-ebd2-405a-aa5b-eb37161aed42', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'dae460cf-9015-44df-852c-5579018c0b8e', true, NULL, '2026-12-01 04:19:24.499388+00', '2026-12-01 04:19:24.499388+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('0ca9e549-8fb2-4c39-9f64-a1f0df87a8d2', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'ca1ab087-d3b9-4528-805f-6d38e598ad1b', true, NULL, '2026-12-01 04:19:24.499392+00', '2026-12-01 04:19:24.499392+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('160da383-b51a-4f22-bad6-cb6ff72972bb', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', '911ff6e7-8e72-4a40-885a-12eaef544815', true, NULL, '2026-12-01 04:19:24.499395+00', '2026-12-01 04:19:24.499396+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('855637f6-dbc8-45e3-bfac-39061cfe0a60', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', '516ef75c-4ab9-43c5-93ac-51fe9c001600', true, NULL, '2026-12-01 04:19:24.4994+00', '2026-12-01 04:19:24.4994+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('b56c0994-5df8-435e-bf43-42a0de352018', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', '7bbe0385-0849-48aa-af92-cc45e4202c52', true, NULL, '2026-12-01 04:19:24.499403+00', '2026-12-01 04:19:24.499404+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('accd3611-64c8-4881-9b23-2ec6da7afb7f', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', '8f9922ff-ca84-49b5-bce8-1e5161fa5ab5', true, NULL, '2026-12-01 04:19:24.499407+00', '2026-12-01 04:19:24.499408+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('7c57b2d5-4b04-461e-a30a-fb16f1fccedf', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'd854a2c3-e88c-4fe4-9ed1-1bf054293ceb', true, NULL, '2026-12-01 04:19:24.499411+00', '2026-12-01 04:19:24.499412+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('a33daaca-2e66-4186-b8f1-8e65d1bac791', 'fa3b3ded-59d4-44a5-94ef-d2a0725f0174', 'f43bd4eb-84fb-4e1a-b5e1-67aff3d40303', true, NULL, '2026-12-01 04:19:24.499416+00', '2026-12-01 04:19:24.499416+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('2b64bbb7-ea00-46af-bbbd-7827a94566ff', 'da4b7e3b-b454-4da6-acd9-d86443766edd', '16e4865f-0c89-4907-ba25-7756f58059bf', true, NULL, '2026-12-01 04:19:24.501905+00', '2026-12-01 04:19:24.501908+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('b8a79ab5-14db-4a7b-96d6-11acef4747e9', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'bf069c41-1a03-49c0-9211-62b2bc0375fc', true, NULL, '2026-12-01 04:19:24.501913+00', '2026-12-01 04:19:24.501914+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('f1d56fe3-1d21-4c5f-9b44-3fc833da6c35', 'da4b7e3b-b454-4da6-acd9-d86443766edd', '5fbf7183-d299-4661-a83d-c52624dfc8a3', true, NULL, '2026-12-01 04:19:24.501917+00', '2026-12-01 04:19:24.501918+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('b6991918-178a-4170-bf71-6ceed27325c3', 'da4b7e3b-b454-4da6-acd9-d86443766edd', '3ded3073-3fd9-4c8e-990d-3c38f1dc4c64', true, NULL, '2026-12-01 04:19:24.501921+00', '2026-12-01 04:19:24.501922+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('93fb185f-62a5-45f3-a3e8-90034e3a0fda', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'f0cab591-2773-403f-9dc8-d9500760a766', true, NULL, '2026-12-01 04:19:24.501925+00', '2026-12-01 04:19:24.501926+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('274305dc-a744-4101-913f-fbe6b08748c4', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'b223dd6e-adb1-48bb-a0fc-259a129bfa96', true, NULL, '2026-12-01 04:19:24.501929+00', '2026-12-01 04:19:24.50193+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('445e3171-eefb-45b0-8587-30bfd41219d7', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'ec367604-e3a5-44f6-b872-2e7a96525960', true, NULL, '2026-12-01 04:19:24.501933+00', '2026-12-01 04:19:24.501933+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('1b9c7f64-5e64-4943-8d0d-2834c13ecf8d', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'fcf52eb3-1f23-4b76-8326-2bbf1b0ed4eb', true, NULL, '2026-12-01 04:19:24.501936+00', '2026-12-01 04:19:24.501937+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('5809d728-3951-43a8-8ad7-2ae552f5908d', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'dae460cf-9015-44df-852c-5579018c0b8e', true, NULL, '2026-12-01 04:19:24.50194+00', '2026-12-01 04:19:24.501941+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('ad7ba5a5-e478-4d2b-ae75-5f503e1499a6', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'ca1ab087-d3b9-4528-805f-6d38e598ad1b', true, NULL, '2026-12-01 04:19:24.501944+00', '2026-12-01 04:19:24.501945+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('ec5ac7a4-f198-4b20-ab93-90acb3d5a2e7', 'da4b7e3b-b454-4da6-acd9-d86443766edd', '911ff6e7-8e72-4a40-885a-12eaef544815', true, NULL, '2026-12-01 04:19:24.501948+00', '2026-12-01 04:19:24.501949+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('9fe4844d-68e2-440c-b4c1-0f9c9a5d81c1', 'da4b7e3b-b454-4da6-acd9-d86443766edd', '516ef75c-4ab9-43c5-93ac-51fe9c001600', true, NULL, '2026-12-01 04:19:24.501953+00', '2026-12-01 04:19:24.501954+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('53170ac1-1bcf-4a80-96d2-11b4f1e93fb5', 'da4b7e3b-b454-4da6-acd9-d86443766edd', '7bbe0385-0849-48aa-af92-cc45e4202c52', true, NULL, '2026-12-01 04:19:24.501957+00', '2026-12-01 04:19:24.501958+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('9b6e21b6-52e5-48b0-baf0-57d57dcc54bf', 'da4b7e3b-b454-4da6-acd9-d86443766edd', '8f9922ff-ca84-49b5-bce8-1e5161fa5ab5', true, NULL, '2026-12-01 04:19:24.501962+00', '2026-12-01 04:19:24.501962+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('8dea6a9d-2c36-44d0-b520-3d19bc1a963f', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'd854a2c3-e88c-4fe4-9ed1-1bf054293ceb', true, NULL, '2026-12-01 04:19:24.501966+00', '2026-12-01 04:19:24.501967+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('d555f484-8bd1-4600-bce4-3826e5c73751', 'da4b7e3b-b454-4da6-acd9-d86443766edd', 'f43bd4eb-84fb-4e1a-b5e1-67aff3d40303', true, NULL, '2026-12-01 04:19:24.50197+00', '2026-12-01 04:19:24.501971+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('0182ab63-3c9f-46ce-bf88-9d234b4abe14', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', '16e4865f-0c89-4907-ba25-7756f58059bf', true, NULL, '2026-12-01 04:22:34.192568+00', '2026-12-01 04:22:34.192573+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('050b9f29-0cd1-4b25-915c-6b546caf1964', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'bf069c41-1a03-49c0-9211-62b2bc0375fc', true, NULL, '2026-12-01 04:22:34.192582+00', '2026-12-01 04:22:34.192583+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('ecb3a8c6-5a66-4c5f-aa2f-0d51f2193208', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', '5fbf7183-d299-4661-a83d-c52624dfc8a3', true, NULL, '2026-12-01 04:22:34.192588+00', '2026-12-01 04:22:34.192589+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('521678a2-72fa-42b0-b6f4-f6c9190f3a78', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', '3ded3073-3fd9-4c8e-990d-3c38f1dc4c64', true, NULL, '2026-12-01 04:22:34.192595+00', '2026-12-01 04:22:34.192596+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('101a030e-503a-44b6-aa64-e70e04694493', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'f0cab591-2773-403f-9dc8-d9500760a766', true, NULL, '2026-12-01 04:22:34.192601+00', '2026-12-01 04:22:34.192602+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('31d57312-630f-4de1-903a-6110838cdc4b', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'b223dd6e-adb1-48bb-a0fc-259a129bfa96', true, NULL, '2026-12-01 04:22:34.192606+00', '2026-12-01 04:22:34.192607+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('e7e0194b-413f-4444-b573-52978219c368', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'ec367604-e3a5-44f6-b872-2e7a96525960', true, NULL, '2026-12-01 04:22:34.192612+00', '2026-12-01 04:22:34.192613+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('bd37796e-f1eb-44cb-a24a-49b64ae4be2b', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'fcf52eb3-1f23-4b76-8326-2bbf1b0ed4eb', true, NULL, '2026-12-01 04:22:34.192618+00', '2026-12-01 04:22:34.192619+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('fda71c56-518d-4600-9df6-d0528673a4ca', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'dae460cf-9015-44df-852c-5579018c0b8e', true, NULL, '2026-12-01 04:22:34.192624+00', '2026-12-01 04:22:34.192625+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('bd460098-d938-448b-8b78-03de032b9eb0', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'ca1ab087-d3b9-4528-805f-6d38e598ad1b', true, NULL, '2026-12-01 04:22:34.19263+00', '2026-12-01 04:22:34.192631+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('45b61aa4-59b2-491f-ba3a-303f3287a2d5', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', '911ff6e7-8e72-4a40-885a-12eaef544815', true, NULL, '2026-12-01 04:22:34.192636+00', '2026-12-01 04:22:34.192637+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('ecacd663-4514-4ed8-8777-94c0c3d58723', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', '516ef75c-4ab9-43c5-93ac-51fe9c001600', true, NULL, '2026-12-01 04:22:34.192643+00', '2026-12-01 04:22:34.192644+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('f4825952-5379-4429-bd6b-cbe4f5cafd49', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', '7bbe0385-0849-48aa-af92-cc45e4202c52', true, NULL, '2026-12-01 04:22:34.192649+00', '2026-12-01 04:22:34.19265+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('d03f0993-6130-4aef-93e3-b8cc0caba406', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', '8f9922ff-ca84-49b5-bce8-1e5161fa5ab5', true, NULL, '2026-12-01 04:22:34.192655+00', '2026-12-01 04:22:34.192656+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('c6c075c5-4da5-4cdc-85a2-64c3e915d346', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'd854a2c3-e88c-4fe4-9ed1-1bf054293ceb', true, NULL, '2026-12-01 04:22:34.192661+00', '2026-12-01 04:22:34.192662+00', NULL, NULL);
INSERT INTO public.machine_parameters (id, machine_id, parameter_definition_id, enabled, unit_override_id, created_at, updated_at, created_by, updated_by) VALUES ('073329a0-54c9-45d4-b8f7-912cd87cbd88', 'f8b79b23-a58e-47e8-8235-5ee22940cc88', 'f43bd4eb-84fb-4e1a-b5e1-67aff3d40303', true, NULL, '2026-12-01 04:22:34.192667+00', '2026-12-01 04:22:34.192668+00', NULL, NULL);
INSERT INTO public.emission_factors (id, fuel_type_code, fuel_name, co2_kg_per_gj, ch4_kg_per_gj, n2o_kg_per_gj, gwp_ch4, gwp_n2o, is_demo, created_at, updated_at, created_by, updated_by) VALUES ('06f48acc-e507-441e-87c0-44a0747cb536', 1, 'Coal (other bituminous)', 94.600000, 0.001000, 0.001500, 28.00, 265.00, true, '2026-12-01 04:28:38.210834+00', '2026-12-01 04:28:38.21084+00', NULL, NULL);
INSERT INTO public.emission_factors (id, fuel_type_code, fuel_name, co2_kg_per_gj, ch4_kg_per_gj, n2o_kg_per_gj, gwp_ch4, gwp_n2o, is_demo, created_at, updated_at, created_by, updated_by) VALUES ('43c8c33f-6af9-4a29-aac9-a1d1fb5ac355', 2, 'Natural Gas', 56.100000, 0.001000, 0.000100, 28.00, 265.00, true, '2026-12-01 04:28:38.213187+00', '2026-12-01 04:28:38.213192+00', NULL, NULL);
INSERT INTO public.emission_factors (id, fuel_type_code, fuel_name, co2_kg_per_gj, ch4_kg_per_gj, n2o_kg_per_gj, gwp_ch4, gwp_n2o, is_demo, created_at, updated_at, created_by, updated_by) VALUES ('c91778e2-3c6b-4ba9-8762-43a8d7565f87', 3, 'Diesel / Gas Oil', 74.100000, 0.003000, 0.000600, 28.00, 265.00, true, '2026-12-01 04:28:38.214856+00', '2026-12-01 04:28:38.21486+00', NULL, NULL);
INSERT INTO public.alert_rules (id, code, name, kpi_code, direction, warning_threshold, critical_threshold, is_active, is_demo, created_at, updated_at, created_by, updated_by) VALUES ('32a764f8-57d1-4dfb-877c-8a92cc634cda', 'BOILER_EFFICIENCY_LOW', 'Boiler direct efficiency low', 'BOILER_DIRECT_EFFICIENCY', 'LOWER_IS_BETTER', 80.0000, 70.0000, true, true, '2026-12-01 04:28:38.219115+00', '2026-12-01 04:28:38.219119+00', NULL, NULL);
INSERT INTO public.alert_rules (id, code, name, kpi_code, direction, warning_threshold, critical_threshold, is_active, is_demo, created_at, updated_at, created_by, updated_by) VALUES ('ac41023f-ffed-491c-a543-85348a024967', 'BOILER_LOAD_HIGH', 'Boiler steam load high', 'BOILER_STEAM_LOAD', 'HIGHER_IS_BETTER', 100.0000, 110.0000, true, true, '2026-12-01 04:28:38.221103+00', '2026-12-01 04:28:38.221107+00', NULL, NULL);

-- Demo users (passwords bcrypt-hashed; plaintext dev-only values documented in README)
-- admin@mpmp.io / AdminDev#2026  (SUPER_ADMIN, no organization)
-- all other demo users / DemoUser#2026
INSERT INTO public.users (id, organization_id, email, full_name, password_hash, status, failed_login_count, locked_until, created_at, updated_at, created_by, updated_by, is_active, deleted_at) VALUES
('f4036ec9-5413-4111-b47f-4fd793d7db12', NULL, 'admin@mpmp.io', 'Super Admin', '$2b$10$QyrDB3WuFhF9zCqhYqCRWuOFCBj7eJwZj25zSjkz7Z/Fn5QYHDxPG', 'ACTIVE', 0, NULL, now(), now(), NULL, NULL, true, NULL),
('cd3757e7-4b38-4e3a-9ce2-64cc746e0d61', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', 'orgadmin@mpmp.io', 'Org Admin', '$2b$10$d9VjQGQuXElsU3K7VLMEW.nV4uKNCSmfAjRArlH66iNp25Tyz0One', 'ACTIVE', 0, NULL, now(), now(), NULL, NULL, true, NULL),
('452b22ba-5f06-42a3-aeee-5ced1767b10c', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', 'engineer@mpmp.io', 'Site Engineer', '$2b$10$d9VjQGQuXElsU3K7VLMEW.nV4uKNCSmfAjRArlH66iNp25Tyz0One', 'ACTIVE', 0, NULL, now(), now(), NULL, NULL, true, NULL),
('f44331fd-bf41-4602-9e61-762c32c9ad2f', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', 'operator@mpmp.io', 'Shift Operator', '$2b$10$d9VjQGQuXElsU3K7VLMEW.nV4uKNCSmfAjRArlH66iNp25Tyz0One', 'ACTIVE', 0, NULL, now(), now(), NULL, NULL, true, NULL),
('e4c61301-28c4-4ca3-a760-be5bd69646e5', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', 'maintenance@mpmp.io', 'Maintenance Lead', '$2b$10$d9VjQGQuXElsU3K7VLMEW.nV4uKNCSmfAjRArlH66iNp25Tyz0One', 'ACTIVE', 0, NULL, now(), now(), NULL, NULL, true, NULL),
('700345fa-a748-4d31-8224-55089e3d11e7', 'c17227f3-e1b1-4904-858d-323f8f3d6ed0', 'viewer@mpmp.io', 'Report Viewer', '$2b$10$d9VjQGQuXElsU3K7VLMEW.nV4uKNCSmfAjRArlH66iNp25Tyz0One', 'ACTIVE', 0, NULL, now(), now(), NULL, NULL, true, NULL);

INSERT INTO public.user_roles (user_id, role_id) VALUES ('f4036ec9-5413-4111-b47f-4fd793d7db12', '8b3c059c-39ac-436d-9ae6-34a68101e594');
INSERT INTO public.user_roles (user_id, role_id) VALUES ('cd3757e7-4b38-4e3a-9ce2-64cc746e0d61', '97a68d43-d92b-4c18-ba7d-42bd4f9e7683');
INSERT INTO public.user_roles (user_id, role_id) VALUES ('452b22ba-5f06-42a3-aeee-5ced1767b10c', '170f77bb-3f61-475b-b385-a7950331f22e');
INSERT INTO public.user_roles (user_id, role_id) VALUES ('f44331fd-bf41-4602-9e61-762c32c9ad2f', '3e07c030-3be2-41db-bfc3-3903227acc2e');
INSERT INTO public.user_roles (user_id, role_id) VALUES ('e4c61301-28c4-4ca3-a760-be5bd69646e5', 'a3a94b84-dc7f-4bc2-978d-098e65ff58b5');
INSERT INTO public.user_roles (user_id, role_id) VALUES ('700345fa-a748-4d31-8224-55089e3d11e7', 'c4d6267a-214f-4ea0-ae12-aa729298b8e4');
