# Os Meus Videos

Pagina estatica segura para mostrar videos e playlists do YouTube aprovados pelos pais.

## Configuracao

1. Crie um projeto no Supabase.
2. Execute `supabase_setup.sql` no SQL Editor.
3. No Supabase, crie o utilizador de pais em Authentication > Users.
4. Em `app.v2.js`, altere:
   - `SENHA_PAIS`
   - `EMAIL_PAI_PRINCIPAL`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
5. Publique a pasta em qualquer servidor estatico, GitHub Pages ou Vercel.

## Seguranca

- Nunca adicione `service_role`, Secret Key ou senha no frontend.
- Use apenas a Publishable/Anon Key.
- Configure as politicas RLS com `supabase_setup.sql`.
- Este projeto nao deve guardar credenciais reais ou dados pessoais no repositorio.
