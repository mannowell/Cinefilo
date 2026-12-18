# 🎬 Cinefilo — as minhas produções

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg?logo=nodedotjs)](https://nodejs.org/)

Gestor pessoal de filmes e séries: adicionar, editar, excluir e filtrar
produções, com busca automática de dados no
[TMDB](https://www.themoviedb.org/) quando a API está ligada e com chave.

## Dois modos (declarados na página)

1. **API ligada** (local ou VM): a lista fica guardada no servidor
   (`productions.json`) e a busca TMDB funciona se `TMDB_API_KEY`
   estiver definida no servidor.
2. **Publicado estático** (Vercel, plano gratuito): sem servidor, a lista
   fica guardada **só no dispositivo** (`localStorage`), semeada na
   primeira visita com a lista do repositório. A busca TMDB fica
   indisponível neste modo — a página diz isso em vez de inventar
   resultados. A chave TMDB nunca vai para o navegador.

Sem chave configurada, a busca responde **503** com mensagem clara.
Nada fictício: sem TMDB, preenches os campos manualmente.

## Como correr (API + web)

```bash
npm install
TMDB_API_KEY=a_tua_chave npm start   # chave opcional, só para a busca
# http://localhost:3000
```

Variáveis (ver `.env.example`): `TMDB_API_KEY`, `PORT`, `CORS_ORIGIN`
(vazio = CORS fechado, só mesma origem).

## Publicar como web + PWA (Vercel)

O `vercel.json` já trata do build gratuito: gera os ícones PWA por
código (`scripts/generate-icons.py`) e copia a semente
`productions.json` para `public/`. Output: `public/`.
No iPhone: Safari → Partilhar → Adicionar ao ecrã principal.

## Testes

```bash
npm test   # node:test — validação, CRUD, busca com/sem chave, erros
```

## API

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/health` | Estado e se o TMDB está configurado |
| GET | `/api/productions` | Lista todas as produções |
| POST | `/api/productions` | Adiciona (validação completa) |
| PUT | `/api/productions/:id` | Atualiza |
| DELETE | `/api/productions/:id` | Remove |
| GET | `/api/search-media?query=` | Busca no TMDB (503 sem chave) |

## Estrutura

```
Cinefilo/
├── lib/app.js                  # API Express testável (createApp)
├── server.js                   # Arranque do servidor
├── productions.json            # Lista guardada / semente do modo estático
├── public/
│   ├── index.html              # Página única (formulário + lista)
│   ├── js/app.js               # Frontend (modo API ou local)
│   ├── style.css
│   ├── manifest.webmanifest    # PWA
│   └── sw.js                   # Service worker (só app shell)
├── scripts/generate-icons.py   # Ícones PWA por código
└── tests/api.test.js
```

## Limites honestos

- Armazenamento em ficheiro JSON: uso pessoal, sem concorrência nem
  autenticação. Não expor a API publicamente sem proteção.
- A busca TMDB depende de chave própria e dos limites da API deles.

## Autor e licença

**Wellison Oliveira** ([@mannowell](https://github.com/mannowell)) ·
Licença [MIT](LICENSE).
