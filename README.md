# Safe Videos

Página estática para apresentar vídeos e playlists do YouTube aprovados pelos pais para as crianças, com acesso administrativo através dos códigos de acesso para os pais escolherem os conteúdos.

## Configuração

1. **Crie um projeto no Supabase:** crie um novo projeto no painel do Supabase.
2. **Prepare a base de dados:** abra o **SQL Editor** no Supabase e execute `supabase_setup.sql`.
3. **Crie o utilizador de pais:** no Supabase, aceda a **Authentication > Users** e crie o utilizador administrativo dos pais.
4. **Configure `app.v2.js`:** abra `app.v2.js` e preencha os campos usados no acesso administrativo dos pais e na ligação ao Supabase:
   - `SENHA_PAIS` (código/senha de acesso administrativo dos pais para escolher os vídeos)
   - `EMAIL_PAI_PRINCIPAL` (email de acesso administrativo dos pais para escolher os vídeos)
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
5. **Faça o deploy:** publique o projeto de preferência na **Vercel** (utilizando `vercel.json`), ou então no **GitHub Pages** ou noutro servidor estático.

## Deploy manual

Se não estiver a usar um agente, siga os passos manuais de acordo com a opção escolhida:

- **Vercel (preferencial):**
  1. Garanta que o repositório ou a pasta do projeto inclui `vercel.json` e os ficheiros configurados em `app.v2.js`.
  2. Importe o projeto ou publique a pasta do projeto na Vercel e conclua o deploy estático.
- **GitHub Pages (alternativa):**
  1. Envie os ficheiros do projeto para um repositório no GitHub (sem guardar credenciais reais ou dados pessoais no repositório).
  2. Ative o GitHub Pages nas definições do repositório para publicar o conteúdo estático.
- **Outro servidor estático (alternativa):**
  1. Envie os ficheiros estáticos do projeto para o servidor estático escolhido.
  2. Verifique que o servidor entrega os ficheiros estáticos sem expor segredos no frontend.

## Segurança

- Nunca adicione `service_role`, Secret Key ou senha no frontend.
- Use apenas a Publishable/Anon Key.
- Configure as políticas RLS com `supabase_setup.sql`.
- Este projeto não deve guardar credenciais reais ou dados pessoais no repositório.

## Prompt para um agente fazer o deploy

```text
Preciso que prepares e faças o deploy estático do projeto "Safe Videos", de preferência na Vercel (usando `vercel.json`), ou no GitHub Pages / servidor estático se for o caso.

Regras estritas:
- Não inventes funcionalidades, ficheiros, variáveis ou comandos que não existam no repositório. Se faltar alguma informação necessária para o deploy (como o URL do projeto Supabase, a Publishable/Anon Key, `EMAIL_PAI_PRINCIPAL` e `SENHA_PAIS` para acesso administrativo dos pais, ou a escolha entre Vercel, GitHub Pages ou servidor estático), pergunta-me antes de avançar.
- Nunca adiciones `service_role`, Secret Keys ou credenciais reais ao código ou ao repositório.
- Confirma se `supabase_setup.sql` já foi executado no SQL Editor do Supabase e se o utilizador administrativo dos pais foi criado em Authentication > Users (ou indica o que falta fazer no Supabase).
- Verifica `SENHA_PAIS`, `EMAIL_PAI_PRINCIPAL`, `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` em `app.v2.js`, bem como a configuração em `vercel.json`, sem expor segredos no repositório.
- Executa apenas os passos de deploy suportados pelas ferramentas disponíveis e pela plataforma escolhida, e resume no fim o que foi feito e o que ficou pendente.
