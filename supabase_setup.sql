-- Configuração aditiva: nunca limpa ou remove os vídeos existentes.
create table if not exists public.videos (
  id text primary key,
  title text not null,
  is_playlist boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.videos add column if not exists channel_id text;
alter table public.videos add column if not exists channel_title text;

create table if not exists public.parent_emails (
  email text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.authorized_channels (
  channel_id text primary key,
  title text not null,
  created_at timestamptz not null default now()
);

alter table public.videos enable row level security;
alter table public.parent_emails enable row level security;
alter table public.authorized_channels enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.videos to anon, authenticated;
grant insert, delete on public.videos to authenticated;
grant select, insert, delete on public.parent_emails to authenticated;
grant select on public.authorized_channels to anon, authenticated;
grant insert, delete on public.authorized_channels to authenticated;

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

drop policy if exists "Pais veem apenas o seu email" on public.parent_emails;
create policy "Pais veem apenas o seu email"
  on public.parent_emails for select
  to authenticated
  using (email = lower(auth.jwt() ->> 'email'));

drop policy if exists "Canais publicos para leitura" on public.authorized_channels;
create policy "Canais publicos para leitura"
  on public.authorized_channels for select
  to anon, authenticated
  using (true);

drop policy if exists "Pais podem autorizar canais" on public.authorized_channels;
create policy "Pais podem autorizar canais"
  on public.authorized_channels for insert
  to authenticated
  with check (true);

drop policy if exists "Pais podem remover canais" on public.authorized_channels;
create policy "Pais podem remover canais"
  on public.authorized_channels for delete
  to authenticated
  using (true);

drop policy if exists "Pais podem autorizar outros pais" on public.parent_emails;
create policy "Pais podem autorizar outros pais"
  on public.parent_emails for insert
  to authenticated
  with check (true);

drop policy if exists "Pais podem remover autorizacoes" on public.parent_emails;
create policy "Pais podem remover autorizacoes"
  on public.parent_emails for delete
  to authenticated
  using (true);

insert into public.parent_emails (email)
values ('pais@exemplo.com')
on conflict (email) do nothing;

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
