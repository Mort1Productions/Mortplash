-- Production scheduler; isolated WASM fixtures use the same cleanup function directly.
create extension if not exists pg_cron;
select cron.schedule('mortplash-cleanup-finished','*/10 * * * *','select mortplash_private.cleanup_finished_rooms()');
