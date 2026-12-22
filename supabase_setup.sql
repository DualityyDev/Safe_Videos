-- Configuração aditiva: nunca limpa ou remove os vídeos existentes.
create table if not exists public.videos (
  id text primary key,
  title text not null,
  is_playlist boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.videos add column if not exists channel_id text;
alter table public.videos add column if not exists channel_title text;


alter table public.videos enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.videos to anon, authenticated;
grant insert, delete on public.videos to authenticated;

drop policy if exists "Videos publicos para leitura" on public.videos;
create policy "Videos publicos para leitura"
  on public.videos for select
  to anon, authenticated
  using (true);

drop policy if exists "Pais podem adicionar videos" on public.videos;
create policy "Pais podem adicionar videos"
  on public.videos for insert
  to authenticated
  with check (true);

drop policy if exists "Pais podem remover videos" on public.videos;
create policy "Pais podem remover videos"
  on public.videos for delete
  to authenticated
  using (true);


do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'videos'
  ) then
    alter publication supabase_realtime add table public.videos;
  end if;
end $$;
