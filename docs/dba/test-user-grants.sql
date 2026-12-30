\set ON_ERROR_STOP on
-- Manual local test DBA procedure only. Never run from the application.
-- Deployment policy for a separately verified crm_app identity:
-- GRANT SELECT, INSERT, UPDATE ON TABLE public.crm_users TO crm_app;
-- REVOKE DELETE, TRUNCATE ON TABLE public.crm_users FROM crm_app;
-- Do not substitute that role on this isolated instance.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
SELECT system_identifier::text = :'cluster' AS correct_cluster FROM pg_control_system() \gset
\if :correct_cluster
\else
  ROLLBACK;
  \echo Wrong cluster. No changes.
  \quit
\endif
DO $guard$
DECLARE r constant text := 'aivi_test_app';
BEGIN
  IF current_database() <> 'aivi_crm_test' OR current_user <> 'postgres' OR session_user <> 'postgres'
     OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' OR inet_server_port() IS DISTINCT FROM 5432
     OR current_setting('server_version_num')::int / 10000 <> 16
     OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=r AND rolcanlogin AND NOT
        (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit))
     OR EXISTS (SELECT FROM pg_auth_members WHERE member=r::regrole)
     OR has_database_privilege(r,'aivi_crm_dev','CONNECT')
     OR NOT has_database_privilege(r,current_database(),'CONNECT')
     OR has_database_privilege(r,current_database(),'CREATE,TEMP')
     OR has_schema_privilege(r,'public','CREATE')
     OR (SELECT relowner FROM pg_class WHERE oid='public.crm_users'::regclass) <> 'aivi_test_migrator'::regrole
     OR has_table_privilege(r,'public.crm_users','TRIGGER,REFERENCES')
     OR has_table_privilege(r,'public.crm_activity_logs','DELETE,TRUNCATE,UPDATE')
     OR NOT has_sequence_privilege(r,'public.crm_activity_logs_id_seq','USAGE')
     OR EXISTS (SELECT FROM unnest(ARRAY['account_id','actor_uid','action_type','prev_state','new_state','metadata']) c
         WHERE NOT has_column_privilege(r,'public.crm_activity_logs',c,'INSERT'))
  THEN RAISE EXCEPTION 'Unexpected environment or audit grants'; END IF;
END $guard$;
SELECT current_database(),current_user,'aivi_test_app' AS runtime,relacl AS prior_acl
FROM pg_class WHERE oid='public.crm_users'::regclass;
\prompt 'Type APPLY_TEST_USERS after reviewing role and prior ACL: ' answer
SELECT :'answer' = 'APPLY_TEST_USERS' AS approved \gset
\if :approved
  REVOKE DELETE, TRUNCATE ON TABLE public.crm_users FROM aivi_test_app;
  GRANT SELECT, INSERT, UPDATE ON TABLE public.crm_users TO aivi_test_app;
  DO $verify$
  BEGIN
    IF has_table_privilege('aivi_test_app','public.crm_users','DELETE,TRUNCATE')
       OR EXISTS (SELECT FROM unnest(ARRAY['SELECT','INSERT','UPDATE']) p
                  WHERE NOT has_table_privilege('aivi_test_app','public.crm_users',p))
    THEN RAISE EXCEPTION 'Unexpected effective permissions'; END IF;
  END $verify$;
  COMMIT;
\else
  ROLLBACK;
\endif
