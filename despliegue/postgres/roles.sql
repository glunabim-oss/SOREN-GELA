-- Usuarios de la base. Se ejecuta en cada despliegue como administrador y se puede repetir: también rota las claves.
-- soren_migraciones es dueño de los objetos y solo lo usa la instalación. Los privilegios de los demás los aplica
-- la migración a partir de src/datos/roles.ts.
\set ON_ERROR_STOP on
\getenv migraciones CLAVE_BD_MIGRACIONES
\getenv gestion CLAVE_BD_GESTION
\getenv worker CLAVE_BD_WORKER
\getenv portal CLAVE_BD_PORTAL
\getenv respaldo CLAVE_BD_RESPALDO
-- Las claves viajan como parámetro: que no queden en el registro del servidor si algo falla.
SET log_min_error_statement = panic; SET log_statement = none;
SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r) FROM unnest(ARRAY['soren_migraciones','soren_gestion','soren_worker','soren_portal','soren_respaldo']) r WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) \gexec
ALTER ROLE soren_migraciones PASSWORD :'migraciones' CONNECTION LIMIT 5;
ALTER ROLE soren_gestion PASSWORD :'gestion' CONNECTION LIMIT 30;
ALTER ROLE soren_worker PASSWORD :'worker' CONNECTION LIMIT 10;
ALTER ROLE soren_portal PASSWORD :'portal' CONNECTION LIMIT 20;
ALTER ROLE soren_respaldo PASSWORD :'respaldo' CONNECTION LIMIT 3;
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('ALTER DATABASE %I OWNER TO soren_migraciones', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO soren_gestion, soren_worker, soren_portal, soren_respaldo', current_database()) \gexec
-- Una instalación anterior tenía todo a nombre del administrador.
SELECT format('ALTER SCHEMA %I OWNER TO soren_migraciones', nspname) FROM pg_namespace WHERE nspname = 'drizzle' \gexec
SELECT format('ALTER %s %I.%I OWNER TO soren_migraciones', CASE c.relkind WHEN 'v' THEN 'VIEW' WHEN 'S' THEN 'SEQUENCE' ELSE 'TABLE' END, n.nspname, c.relname)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname IN ('public','drizzle') AND c.relkind IN ('r','v','S','p') AND pg_get_userbyid(c.relowner) <> 'soren_migraciones'
  AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a','i','e') AND c.relkind = 'S') \gexec
SELECT format('ALTER FUNCTION %s OWNER TO soren_migraciones', p.oid::regprocedure) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND pg_get_userbyid(p.proowner) <> 'soren_migraciones' AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e') \gexec
