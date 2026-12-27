# Órbita de Cinzas — mesa de RPG

Aventura de ficção científica no navegador, com quatro classes jogáveis, testes de atributos e dado d20 3D. A sala online sincroniza a história, o diário e as rolagens para até quatro tripulantes em aparelhos diferentes.

## Publicação

O workflow em `.github/workflows/deploy-pages.yml` tenta habilitar e publicar o site no GitHub Pages ao receber alterações em `main`. Se a habilitação automática falhar, escolha **Settings → Pages → Build and deployment → GitHub Actions**. O link aparece em **Settings → Pages** depois que o workflow terminar.

GitHub Pages gratuito requer que o repositório seja público. O site é estático e não guarda credenciais privadas.

## Ativar salas online

As partidas entre aparelhos usam Supabase Realtime (Broadcast e Presence); não é necessário criar tabelas. Crie um projeto Supabase, copie a **Project URL** e a **anon/public key** para `supabaseUrl` e `supabaseAnonKey` em `config.js`, publique a alteração e recarregue o site. Nunca use nem publique a chave `service_role`.

Cada pessoa escolhe nome e classe, então cria uma sala ou entra com o convite. O limite é de quatro pessoas simultâneas. Compartilhe o link/código apenas com a tripulação: qualquer pessoa que tenha o convite pode entrar. A sessão sincroniza enquanto ao menos uma pessoa permanecer conectada; o diário também fica salvo localmente em cada aparelho.

## Executar localmente

Abra `index.html` ou sirva a pasta com um servidor estático:

```sh
python3 -m http.server 8000
```

Acesse `http://localhost:8000`. Sem configuração Supabase, a aventura e o dado ainda funcionam em modo solo.
