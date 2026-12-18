'use strict';
/* Cinefilo — API de produções cinematográficas.
   createApp() é testável: recebe ficheiro de dados, chave TMDB e fetch
   injetáveis. Sem TMDB_API_KEY, a busca responde 503 com mensagem clara —
   nunca resultados inventados. */
const express = require('express');
const path = require('path');
const fs = require('fs');

const MOVIE_GENRES = {
  28: 'Ação', 35: 'Comédia', 18: 'Drama', 10749: 'Romance',
  27: 'Terror', 878: 'Ficção Científica', 12: 'Aventura',
  16: 'Animação', 80: 'Crime', 99: 'Documentário',
  10752: 'Guerra', 37: 'Faroeste',
};
const TV_GENRES = {
  10759: 'Ação & Aventura', 16: 'Animação', 35: 'Comédia',
  80: 'Crime', 99: 'Documentário', 18: 'Drama',
  10765: 'Ficção Científica & Fantasia', 10768: 'Guerra & Política',
  9648: 'Mistério', 10762: 'Infantil', 10763: 'Noticiário',
  10764: 'Realidade', 10766: 'Telenovela', 10767: 'Talk Show',
};

function genreName(genreId, mediaType) {
  const genres = mediaType === 'movie' ? MOVIE_GENRES : TV_GENRES;
  return genres[genreId] || 'Outros';
}

function validateProduction(body) {
  const errors = [];
  if (!body || typeof body !== 'object') return ['Corpo do pedido inválido'];
  if (!body.title || typeof body.title !== 'string' || !body.title.trim()) {
    errors.push('Título é obrigatório');
  } else if (body.title.trim().length > 200) {
    errors.push('Título deve ter no máximo 200 caracteres');
  }
  if (!['filme', 'serie'].includes(body.type)) {
    errors.push('Tipo deve ser "filme" ou "serie"');
  }
  const year = Number(body.year);
  if (body.year === undefined || body.year === null || body.year === '' ||
      !Number.isInteger(year) || year < 1888 || year > new Date().getFullYear() + 5) {
    errors.push('Ano inválido');
  }
  if (body.genre !== undefined && body.genre !== null &&
      (typeof body.genre !== 'string' || body.genre.length > 60)) {
    errors.push('Género deve ser texto com no máximo 60 caracteres');
  }
  if (body.rating !== undefined && body.rating !== null && body.rating !== '') {
    const rating = Number(body.rating);
    if (Number.isNaN(rating) || rating < 0 || rating > 10) {
      errors.push('Avaliação deve estar entre 0 e 10');
    }
  }
  return errors;
}

function normalizeProduction(body, id) {
  return {
    id,
    title: body.title.trim(),
    type: body.type,
    genre: (body.genre || '').trim(),
    year: Number(body.year),
    rating: body.rating !== undefined && body.rating !== null && body.rating !== ''
      ? Number(body.rating) : null,
  };
}

function mapTmdbItem(item) {
  const dateStr = item.media_type === 'movie' ? item.release_date : item.first_air_date;
  const year = dateStr ? new Date(dateStr).getFullYear() : NaN;
  return {
    id: item.id,
    title: item.media_type === 'movie' ? item.title : item.name,
    originalTitle: item.media_type === 'movie' ? item.original_title : item.original_name,
    type: item.media_type === 'movie' ? 'filme' : 'serie',
    genre: Array.isArray(item.genre_ids) && item.genre_ids.length > 0
      ? genreName(item.genre_ids[0], item.media_type)
      : 'Não especificado',
    year: Number.isInteger(year) ? year : null,
    rating: item.vote_average ? Number(item.vote_average.toFixed(1)) : null,
    poster: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null,
  };
}

function createApp(options = {}) {
  const dataFile = options.dataFile || path.join(__dirname, '..', 'productions.json');
  const tmdbApiKey = options.tmdbApiKey !== undefined
    ? options.tmdbApiKey : (process.env.TMDB_API_KEY || '');
  const fetchImpl = options.fetchImpl || fetch;
  const corsOrigin = options.corsOrigin !== undefined
    ? options.corsOrigin : (process.env.CORS_ORIGIN || '');

  function loadProductions() {
    try {
      if (fs.existsSync(dataFile)) {
        const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch (error) {
      console.error('Erro ao carregar produções:', error.message);
    }
    return [];
  }

  let productions = loadProductions();

  function saveProductions() {
    fs.writeFileSync(dataFile, JSON.stringify(productions, null, 2), 'utf8');
  }

  const app = express();
  app.disable('x-powered-by');

  if (corsOrigin) {
    app.use((req, res, next) => {
      res.set('Access-Control-Allow-Origin', corsOrigin);
      res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      next();
    });
  }

  app.use(express.json({ limit: '64kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, tmdbConfigured: Boolean(tmdbApiKey), productions: productions.length });
  });

  app.get('/api/search-media', async (req, res) => {
    const query = typeof req.query.query === 'string' ? req.query.query.trim() : '';
    const language = typeof req.query.language === 'string' && req.query.language
      ? req.query.language : 'pt-BR';
    if (!query) {
      return res.status(400).json({ message: 'Parâmetro "query" é obrigatório' });
    }
    if (query.length > 200) {
      return res.status(400).json({ message: 'Parâmetro "query" demasiado longo' });
    }
    if (!tmdbApiKey) {
      return res.status(503).json({
        message: 'Busca TMDB indisponível: chave não configurada no servidor. ' +
          'Defina a variável de ambiente TMDB_API_KEY onde a API corre.',
      });
    }
    try {
      const url = 'https://api.themoviedb.org/3/search/multi?' +
        new URLSearchParams({ api_key: tmdbApiKey, query, language });
      const response = await fetchImpl(url);
      if (!response.ok) {
        return res.status(502).json({
          message: `TMDB respondeu com erro (HTTP ${response.status}). ` +
            'Verifique se a chave TMDB_API_KEY é válida.',
        });
      }
      const data = await response.json();
      const results = (Array.isArray(data.results) ? data.results : [])
        .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
        .map(mapTmdbItem);
      res.json(results);
    } catch (error) {
      console.error('Erro ao buscar mídia:', error.message);
      res.status(502).json({ message: 'Erro ao contactar o TMDB. Tente novamente.' });
    }
  });

  app.get('/api/productions', (req, res) => {
    res.json(productions);
  });

  app.post('/api/productions', (req, res) => {
    const errors = validateProduction(req.body);
    if (errors.length > 0) return res.status(400).json({ message: errors.join(', ') });
    const nextId = productions.length === 0
      ? 1 : Math.max(...productions.map((p) => p.id)) + 1;
    const production = normalizeProduction(req.body, nextId);
    productions.push(production);
    saveProductions();
    res.status(201).json(production);
  });

  function parseId(req, res) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      res.status(400).json({ message: 'Id inválido' });
      return null;
    }
    return id;
  }

  app.put('/api/productions/:id', (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const index = productions.findIndex((prod) => prod.id === id);
    if (index === -1) return res.status(404).json({ message: 'Produção não encontrada.' });
    const merged = { ...productions[index], ...req.body };
    const errors = validateProduction(merged);
    if (errors.length > 0) return res.status(400).json({ message: errors.join(', ') });
    productions[index] = normalizeProduction(merged, id);
    saveProductions();
    res.json(productions[index]);
  });

  app.delete('/api/productions/:id', (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const index = productions.findIndex((prod) => prod.id === id);
    if (index === -1) return res.status(404).json({ message: 'Produção não encontrada.' });
    productions.splice(index, 1);
    saveProductions();
    res.json({ message: 'Produção removida com sucesso.' });
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ message: 'Rota não encontrada.' });
  });

  // JSON inválido e outros erros de parsing: mensagem clara, sem stack.
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ message: 'JSON inválido no corpo do pedido.' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ message: 'Corpo do pedido demasiado grande.' });
    }
    next(err);
  });

  return app;
}

module.exports = { createApp, validateProduction, mapTmdbItem, genreName };
