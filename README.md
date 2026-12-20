# 🎬 Cinefilo — as minhas produções

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg?logo=nodedotjs)](https://nodejs.org/)

Gestor pessoal de filmes e séries: adicionar, editar, excluir e filtrar
produções, com busca automática de dados no
[TMDB](https://www.themoviedb.org/) quando a API está ligada e com chave.

## Publicação

- **Oficial (Vercel, app completo com API):** https://cinefilo-gules.vercel.app/
- **Demo estática (GitHub Pages, modo local, sem API):** https://mannowell.github.io/Cinefilo/

## Dois modos (declarados na página)

1. **API ligada** (local ou VM): a lista fica guardada no servidor
   (`productions.json`) e a busca TMDB funciona se `TMDB_API_KEY`
   estiver definida no servidor.
2. **Publicado estático** (Vercel, plano gratuito): sem servidor, a lista
   fica guardada **só no dispositivo** (`localStorage`), semeada na
   primeira visita com os dados atuais. Exportar/importar JSON na página
   para levar a lista entre dispositivos. A busca TMDB fica desligada
   neste modo (a chave nunca vai para o browser).

A página deteta o modo sozinha (`GET /api/health`) e mostra-o no topo.

## Correr localmente

```bash
npm install
npm start          # http://localhost:3000
npm test           # testes (node --test)
```

Variáveis de ambiente (opcionais):

| Variável | Para quê |
|---|---|
| `PORT` | porta do servidor (predefinição 3000) |
| `TMDB_API_KEY` | ativa a busca TMDB no servidor |
| `DATA_FILE` | caminho do JSON de dados (predefinição `productions.json`) |

Sem `TMDB_API_KEY`, a busca responde 503 e a página cai para o modo
local — nada parte.

## Publicar como web + PWA (Vercel)

O endereço oficial é o deploy na Vercel: https://cinefilo-gules.vercel.app/
(app completo, com API). O GitHub Pages
(https://mannowell.github.io/Cinefilo/) é apenas uma demo estática em
modo local, sem API.

O repositório está pronto para a Vercel: `vercel.json` publica a pasta
`public/` como site estático e `public/manifest.json` + `public/sw.js`
tornam-no instalável como app (PWA) no telemóvel e no computador.
Basta importar o repositório na Vercel — sem build, sem variáveis.

## API

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/health` | `{ok, tmdb}` — modo e TMDB |
| GET | `/api/productions` | lista completa |
| POST | `/api/productions` | cria (valida título e tipo) |
| PUT | `/api/productions/:id` | atualiza |
| DELETE | `/api/productions/:id` | exclui |
| GET | `/api/tmdb/search?title=&type=` | busca TMDB (503 sem chave) |

## Estrutura

```
public/          página, estilos, script, PWA (manifest + sw)
src/app.js       API Express (sem listen; testável)
src/server.js    arranca o servidor
src/store.js     leitura/escrita atómica do JSON
tests/           testes da API e da lógica da página
productions.json dados atuais (semente do modo local)
```

## Licença

MIT — ver [LICENSE](LICENSE).
