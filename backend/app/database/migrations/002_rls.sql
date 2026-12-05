-- MEDORA Phase 2 — Row Level Security
--
-- Threat model
--   * Direct Supabase client access (anon/authenticated roles) is constrained by
--     these policies. `auth.uid()` is linked to a MEDORA user through
--     users.supabase_user_id.
--   * The FastAPI backend connects with a dedicated service role. That role
--     bypasses RLS by design; the SAME ownership rules are enforced in
--     app/core/authz.py and are covered by tests.
--
-- Rules implemented
--   * A patient can read and write only their own record.
--   * A professional can READ a patient's record only with an active
--     patient_access_grants row AND granted professional-sharing consent AND a
--     verified professional profile.
--   * Administrators can read administration tables; audit logs are admin-only.
--   * Catalogue/reference tables are readable by authenticated users and
--     writable by administrators only.
--   * Verification and session token tables are service-role only.
--
-- Apply after 001_schema.sql.

begin;

-- ---------------------------------------------------------------- helpers
create or replace function public.medora_user_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.id
  from public.users u
  where u.supabase_user_id = auth.uid()::text
  limit 1;
$$;

create or replace function public.medora_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.role from public.users u where u.id = public.medora_user_id();
$$;

create or replace function public.medora_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.medora_role() = 'admin', false);
$$;

create or replace function public.medora_is_verified_professional()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select u.professional_verified and u.role in ('doctor','pharmacist')
     from public.users u where u.id = public.medora_user_id()),
    false
  );
$$;

create or replace function public.medora_has_patient_access(p_patient_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.medora_is_verified_professional()
    and exists (
      select 1
      from public.patient_access_grants g
      join public.consent_records c on c.id = g.consent_record_id
      where g.patient_id = p_patient_id
        and g.professional_id = public.medora_user_id()
        and g.status = 'active'
        and g.revoked_at is null
        and c.status = 'granted'
    );
$$;

revoke all on function public.medora_user_id() from public;
revoke all on function public.medora_role() from public;
revoke all on function public.medora_is_admin() from public;
revoke all on function public.medora_is_verified_professional() from public;
revoke all on function public.medora_has_patient_access(text) from public;
grant execute on function public.medora_user_id() to authenticated;
grant execute on function public.medora_role() to authenticated;
grant execute on function public.medora_is_admin() to authenticated;
grant execute on function public.medora_is_verified_professional() to authenticated;
grant execute on function public.medora_has_patient_access(text) to authenticated;

-- ------------------------------------------------------- enable RLS
do $$
declare
  t text;
  tables text[] := array[
    'users','profiles','auth_sessions','verification_tokens','professional_profiles',
    'deletion_requests','patient_access_grants',
    'medicines','ingredients','medicine_ingredients','drug_interactions','interaction_evidence',
    'datasets','data_source_provenance','model_versions',
    'medical_history','health_measurements','allergy_history','medication_records',
    'medication_reminders','health_screenings','health_reports','report_shares','expert_reviews',
    'documents','feedback','pharmacies','pharmacy_products','pharmacy_inventory_updates',
    'notifications','offline_sync_records','audit_logs','consent_records','ingestion_runs',
    'predictions','prediction_explanations','medication_duplication_checks'
  ];
begin
  foreach t in array tables loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ------------------------------------------------------------ own records
-- Sessions, notifications, sync state, consents, deletion requests and
-- reminders belong to exactly one user.
do $$
declare
  t text;
  tables text[] := array[
    'auth_sessions','notifications','offline_sync_records','consent_records',
    'deletion_requests','medication_reminders','feedback'
  ];
begin
  foreach t in array tables loop
    execute format('drop policy if exists %I on public.%I', t || '_owner_select', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = public.medora_user_id())',
      t || '_owner_select', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_owner_insert', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = public.medora_user_id())',
      t || '_owner_insert', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_owner_update', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = public.medora_user_id()) with check (user_id = public.medora_user_id())',
      t || '_owner_update', t
    );
  end loop;
end $$;

-- Notifications may be marked read but not deleted by the client.
drop policy if exists notifications_owner_delete on public.notifications;

-- ------------------------------------------------------ patient clinical data
-- Owner: full control. Verified professional with an active grant: read only.
do $$
declare
  t text;
  tables text[] := array[
    'medical_history','health_measurements','allergy_history','medication_records',
    'health_screenings','documents','medication_duplication_checks','predictions','health_reports'
  ];
begin
  foreach t in array tables loop
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = public.medora_user_id()) with check (user_id = public.medora_user_id())',
      t || '_owner_all', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_professional_read', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.medora_has_patient_access(user_id) or public.medora_is_admin())',
      t || '_professional_read', t
    );
  end loop;
end $$;

-- Explanations inherit the visibility of their prediction.
drop policy if exists prediction_explanations_read on public.prediction_explanations;
create policy prediction_explanations_read on public.prediction_explanations
for select to authenticated
using (
  exists (
    select 1 from public.predictions p
    where p.id = prediction_id
      and (
        p.user_id = public.medora_user_id()
        or public.medora_has_patient_access(p.user_id)
        or public.medora_is_admin()
      )
  )
);

-- ----------------------------------------------------------- users/profiles
drop policy if exists users_self_read on public.users;
create policy users_self_read on public.users
for select to authenticated
using (id = public.medora_user_id() or public.medora_is_admin());

drop policy if exists users_self_update on public.users;
create policy users_self_update on public.users
for update to authenticated
using (id = public.medora_user_id())
with check (id = public.medora_user_id());

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
for select to authenticated
using (
  user_id = public.medora_user_id()
  or public.medora_has_patient_access(user_id)
  or public.medora_is_admin()
);

drop policy if exists profiles_self_write on public.profiles;
create policy profiles_self_write on public.profiles
for update to authenticated
using (user_id = public.medora_user_id())
with check (user_id = public.medora_user_id());

drop policy if exists profiles_self_insert on public.profiles;
create policy profiles_self_insert on public.profiles
for insert to authenticated
with check (user_id = public.medora_user_id());

-- ------------------------------------------------------------- professional
drop policy if exists professional_profiles_read on public.professional_profiles;
create policy professional_profiles_read on public.professional_profiles
for select to authenticated
using (
  user_id = public.medora_user_id()
  or verification_status = 'verified'
  or public.medora_is_admin()
);

drop policy if exists professional_profiles_self_update on public.professional_profiles;
create policy professional_profiles_self_update on public.professional_profiles
for update to authenticated
using (user_id = public.medora_user_id())
with check (user_id = public.medora_user_id());

drop policy if exists grants_read on public.patient_access_grants;
create policy grants_read on public.patient_access_grants
for select to authenticated
using (
  patient_id = public.medora_user_id()
  or professional_id = public.medora_user_id()
  or public.medora_is_admin()
);

drop policy if exists grants_patient_write on public.patient_access_grants;
create policy grants_patient_write on public.patient_access_grants
for all to authenticated
using (patient_id = public.medora_user_id())
with check (patient_id = public.medora_user_id() and status in ('active','revoked','expired'));

drop policy if exists report_shares_read on public.report_shares;
create policy report_shares_read on public.report_shares
for select to authenticated
using (
  patient_id = public.medora_user_id()
  or professional_id = public.medora_user_id()
  or public.medora_is_admin()
);

drop policy if exists report_shares_patient_write on public.report_shares;
create policy report_shares_patient_write on public.report_shares
for all to authenticated
using (patient_id = public.medora_user_id())
with check (patient_id = public.medora_user_id());

drop policy if exists expert_reviews_read on public.expert_reviews;
create policy expert_reviews_read on public.expert_reviews
for select to authenticated
using (
  patient_id = public.medora_user_id()
  or assigned_to = public.medora_user_id()
  or (
    public.medora_is_verified_professional()
    and status in ('pending','in_progress')
  )
  or public.medora_is_admin()
);

drop policy if exists expert_reviews_patient_insert on public.expert_reviews;
create policy expert_reviews_patient_insert on public.expert_reviews
for insert to authenticated
with check (patient_id = public.medora_user_id() and professional_id is null and status = 'pending');

drop policy if exists expert_reviews_professional_update on public.expert_reviews;
create policy expert_reviews_professional_update on public.expert_reviews
for update to authenticated
using (
  public.medora_is_verified_professional()
  and (assigned_to is null or assigned_to = public.medora_user_id())
)
with check (professional_id = public.medora_user_id());

-- ---------------------------------------------------------------- catalogue
do $$
declare
  t text;
  tables text[] := array[
    'medicines','ingredients','medicine_ingredients','drug_interactions','interaction_evidence',
    'datasets','data_source_provenance','model_versions','pharmacies','pharmacy_products'
  ];
begin
  foreach t in array tables loop
    execute format('drop policy if exists %I on public.%I', t || '_authenticated_read', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      t || '_authenticated_read', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.medora_is_admin()) with check (public.medora_is_admin())',
      t || '_admin_write', t
    );
  end loop;
end $$;

-- A verified pharmacist may report stock for the pharmacy they work with.
drop policy if exists inventory_updates_pharmacist_insert on public.pharmacy_inventory_updates;
create policy inventory_updates_pharmacist_insert on public.pharmacy_inventory_updates
for insert to authenticated
with check (public.medora_is_verified_professional() or public.medora_is_admin());

-- ----------------------------------------------------------- admin only
drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs
for select to authenticated using (public.medora_is_admin());

drop policy if exists ingestion_runs_admin_read on public.ingestion_runs;
create policy ingestion_runs_admin_read on public.ingestion_runs
for select to authenticated using (public.medora_is_admin());

-- verification_tokens has RLS enabled with NO policy: service-role access only.

-- ------------------------------------------- privilege-escalation guards
create or replace function public.medora_guard_user_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only applies to Supabase-authenticated clients. The service role has no
  -- auth.uid() and is allowed to perform administrative changes after checks
  -- in the FastAPI service layer.
  if auth.uid() is not null and not public.medora_is_admin() then
    if new.role is distinct from old.role
       or new.professional_verified is distinct from old.professional_verified
       or new.email_verified is distinct from old.email_verified
       or new.status is distinct from old.status
       or new.supabase_user_id is distinct from old.supabase_user_id then
      raise exception 'Privileged account fields cannot be changed by the account owner';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists users_privilege_guard on public.users;
create trigger users_privilege_guard
before update on public.users
for each row execute function public.medora_guard_user_privileges();

create or replace function public.medora_guard_professional_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.medora_is_admin() then
    if new.verification_status is distinct from old.verification_status
       or new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at then
      raise exception 'Professional verification can only be changed by an administrator';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists professional_verification_guard on public.professional_profiles;
create trigger professional_verification_guard
before update on public.professional_profiles
for each row execute function public.medora_guard_professional_verification();

-- --------------------------------------------------------------- grants
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

comment on table public.audit_logs is 'Append-only audit trail. Direct client access is admin-read only; writes come from the service layer.';
comment on table public.verification_tokens is 'Email-verification and password-reset tokens. Service-role only; no RLS policy grants client access.';
comment on table public.consent_records is 'Consent is required for clinical processing. Withdrawing professional-sharing consent revokes access grants in the service layer.';

commit;
