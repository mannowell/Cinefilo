'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp, validateProduction, mapTmdbItem } = require('../lib/app');

async function withServer(options, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cinefilo-'));
  const dataFile = path.join(dir, 'productions.json');
  fs.writeFileSync(dataFile, '[]');
  const app = createApp({ dataFile, tmdbApiKey: '', ...options });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base, dataFile);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('validateProduction aceita válido e rejeita inválidos', () => {
  assert.deepEqual(validateProduction({ title: 'X', type: 'filme', year: 2000 }), []);
  assert.ok(validateProduction({ title: '', type: 'filme', year: 2000 }).length > 0);
  assert.ok(validateProduction({ title: 'X', type: 'livro', year: 2000 }).length > 0);
  assert.ok(validateProduction({ title: 'X', type: 'filme', year: 1800 }).length > 0);
  assert.ok(validateProduction({ title: 'X', type: 'filme', year: 2000.5 }).length > 0);
  assert.ok(validateProduction({ title: 'X', type: 'serie', year: 2020, rating: 11 }).length > 0);
});

test('mapTmdbItem mapeia filme e série, ano ausente vira null', () => {
  const movie = mapTmdbItem({
    id: 1, media_type: 'movie', title: 'Filme', original_title: 'Movie',
    genre_ids: [28], release_date: '2020-05-01', vote_average: 7.26, poster_path: '/p.jpg',
  });
  assert.equal(movie.type, 'filme');
  assert.equal(movie.genre, 'Ação');
  assert.equal(movie.year, 2020);
  assert.equal(movie.rating, 7.3);
  const tv = mapTmdbItem({
    id: 2, media_type: 'tv', name: 'Série', original_name: 'Show',
    genre_ids: [], first_air_date: '', vote_average: 0, poster_path: null,
  });
  assert.equal(tv.year, null);
  assert.equal(tv.rating, null);
  assert.equal(tv.poster, null);
});

test('health declara TMDB não configurado sem chave', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/health`);
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.tmdbConfigured, false);
  });
});

test('busca sem chave responde 503 honesto, sem resultados inventados', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/search-media?query=matrix`);
    const data = await res.json();
    assert.equal(res.status, 503);
    assert.match(data.message, /TMDB_API_KEY/);
  });
});

test('busca sem query responde 400', async () => {
  await withServer({ tmdbApiKey: 'chave-de-teste' }, async (base) => {
    const res = await fetch(`${base}/api/search-media`);
    assert.equal(res.status, 400);
  });
});

test('busca com chave usa fetch injetado e filtra pessoas', async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      results: [
        { id: 1, media_type: 'movie', title: 'Matrix', original_title: 'The Matrix', genre_ids: [878], release_date: '1999-03-31', vote_average: 8.2, poster_path: null },
        { id: 2, media_type: 'person', name: 'Alguém' },
      ],
    }),
  });
  await withServer({ tmdbApiKey: 'chave-de-teste', fetchImpl }, async (base) => {
    const res = await fetch(`${base}/api/search-media?query=matrix`);
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.length, 1);
    assert.equal(data[0].title, 'Matrix');
    assert.equal(data[0].genre, 'Ficção Científica');
  });
});

test('busca com chave inválida (TMDB 401) responde 502 claro', async () => {
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({}) });
  await withServer({ tmdbApiKey: 'chave-errada', fetchImpl }, async (base) => {
    const res = await fetch(`${base}/api/search-media?query=matrix`);
    const data = await res.json();
    assert.equal(res.status, 502);
    assert.match(data.message, /401/);
  });
});

test('CRUD completo persiste no ficheiro de dados', async () => {
  await withServer({}, async (base, dataFile) => {
    const created = await fetch(`${base}/api/productions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Tropa de Elite', type: 'filme', genre: 'Drama', year: 2007, rating: 8 }),
    });
    assert.equal(created.status, 201);
    const prod = await created.json();
    assert.equal(prod.id, 1);

    const list = await (await fetch(`${base}/api/productions`)).json();
    assert.equal(list.length, 1);
    assert.equal(JSON.parse(fs.readFileSync(dataFile, 'utf8')).length, 1);

    const updated = await fetch(`${base}/api/productions/${prod.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 8.5 }),
    });
    assert.equal((await updated.json()).rating, 8.5);

    const removed = await fetch(`${base}/api/productions/${prod.id}`, { method: 'DELETE' });
    assert.equal(removed.status, 200);
    assert.equal((await (await fetch(`${base}/api/productions`)).json()).length, 0);
  });
});

test('POST inválido responde 400 e não guarda', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/productions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '', type: 'filme', year: 2000 }),
    });
    assert.equal(res.status, 400);
    assert.equal((await (await fetch(`${base}/api/productions`)).json()).length, 0);
  });
});

test('id inválido 400, inexistente 404, rota desconhecida 404', async () => {
  await withServer({}, async (base) => {
    assert.equal((await fetch(`${base}/api/productions/abc`, { method: 'DELETE' })).status, 400);
    assert.equal((await fetch(`${base}/api/productions/99`, { method: 'DELETE' })).status, 404);
    assert.equal((await fetch(`${base}/api/nao-existe`)).status, 404);
  });
});

test('JSON inválido responde 400 claro', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/productions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalido',
    });
    assert.equal(res.status, 400);
    assert.match((await res.json()).message, /JSON inválido/);
  });
});
