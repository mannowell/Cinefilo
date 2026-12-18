'use strict';
const { createApp } = require('./lib/app');

const PORT = process.env.PORT || 3000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Cinefilo a correr em http://localhost:${PORT}`);
  if (!process.env.TMDB_API_KEY) {
    console.log('Aviso: TMDB_API_KEY não definida — busca automática desativada (503 honesto).');
  }
});
