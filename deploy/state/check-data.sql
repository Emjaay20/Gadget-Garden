-- Check every durable row, including its values, without printing customer data.
-- Run with psql -XAt during migration, once against each database.
SELECT format(
    'SELECT %L, count(*), md5(string_agg(md5(row_to_json(t)::text), '''' ORDER BY md5(row_to_json(t)::text))) FROM public.%I t',
    tablename, tablename
)
FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('cache','cache_locks')
ORDER BY tablename \gexec
SELECT sequencename, last_value FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename;
