-- Add `participants` to the realtime publication so participant joins/updates
-- stream to connected clients. Idempotent: skips if already published.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'participants'
  ) then
    alter publication supabase_realtime add table participants;
  end if;
end $$;
