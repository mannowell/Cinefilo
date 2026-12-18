'use strict';
/* Cinefilo — frontend com dois modos declarados:
   1) API ligada: CRUD em /api/productions e busca TMDB via servidor.
   2) Publicado estático (sem API): lista guardada só neste dispositivo
      (localStorage), semeada na primeira visita com productions.json do
      repositório. Busca TMDB indisponível neste modo — dito na UI,
      sem resultados inventados. */

const STORAGE_KEY = 'cinefilo.productions.v1';
let mode = 'local'; // 'api' | 'local'
let productions = [];
let editingId = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function showToast(message, kind = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `show ${kind === 'success' ? '' : kind}`;
  setTimeout(() => { toast.className = ''; }, 4000);
}

function validateLocal(prod) {
  if (!prod.title) return 'Título é obrigatório';
  if (!['filme', 'serie'].includes(prod.type)) return 'Tipo deve ser filme ou série';
  if (!Number.isInteger(prod.year) || prod.year < 1888 || prod.year > new Date().getFullYear() + 5) {
    return 'Ano inválido';
  }
  if (prod.rating !== null && (Number.isNaN(prod.rating) || prod.rating < 0 || prod.rating > 10)) {
    return 'Avaliação deve estar entre 0 e 10';
  }
  return null;
}

function saveLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(productions));
}

async function loadLocal() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try { productions = JSON.parse(stored); return; } catch { /* cai para a semente */ }
  }
  try {
    const res = await fetch('productions.json');
    productions = res.ok ? await res.json() : [];
  } catch {
    productions = [];
  }
  saveLocal();
}

async function detectMode() {
  const banner = document.getElementById('mode-banner');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch('/api/health', { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('sem API');
    const health = await res.json();
    mode = 'api';
    banner.textContent = health.tmdbConfigured
      ? 'Modo API: lista guardada no servidor e busca TMDB ativa.'
      : 'Modo API: lista guardada no servidor. Busca TMDB desativada — ' +
        'falta TMDB_API_KEY no servidor.';
    productions = await (await fetch('/api/productions')).json();
  } catch {
    mode = 'local';
    await loadLocal();
    banner.textContent = 'Modo publicado: a lista fica guardada só neste dispositivo ' +
      '(começou com a lista do repositório). Busca TMDB precisa da API a correr ' +
      'com TMDB_API_KEY — aqui adicionas manualmente.';
  }
  renderProductions();
}

function filteredProductions() {
  const q = document.getElementById('search').value.trim().toLowerCase();
  const type = document.getElementById('type-filter').value;
  return productions.filter((prod) => {
    if (type && prod.type !== type) return false;
    if (!q) return true;
    return prod.title.toLowerCase().includes(q) ||
      (prod.genre || '').toLowerCase().includes(q) ||
      String(prod.year).includes(q);
  });
}

function renderProductions() {
  const listDiv = document.getElementById('list');
  const items = filteredProductions();
  if (items.length === 0) {
    listDiv.innerHTML = '<p class="muted">Nenhuma produção encontrada.</p>';
    return;
  }
  listDiv.innerHTML = items.map((prod) => `
    <article class="production-item">
      <div>
        <h3>${escapeHtml(prod.title)}</h3>
        <p class="badges">
          <span>${prod.type === 'serie' ? 'Série' : 'Filme'}</span>
          <span>${escapeHtml(prod.genre || 'Sem género')}</span>
          <span>${escapeHtml(prod.year)}</span>
          <span>★ ${prod.rating ?? '—'}/10</span>
        </p>
      </div>
      <div class="item-actions">
        <button type="button" data-edit="${prod.id}">Editar</button>
        <button type="button" class="danger" data-delete="${prod.id}">Excluir</button>
      </div>
    </article>`).join('');
  listDiv.querySelectorAll('[data-edit]').forEach((btn) =>
    btn.addEventListener('click', () => startEdit(Number(btn.dataset.edit))));
  listDiv.querySelectorAll('[data-delete]').forEach((btn) =>
    btn.addEventListener('click', () => handleDelete(Number(btn.dataset.delete))));
}

function formValues() {
  const ratingRaw = document.getElementById('rating').value;
  return {
    title: document.getElementById('title').value.trim(),
    type: document.getElementById('type').value,
    genre: document.getElementById('genre').value.trim(),
    year: parseInt(document.getElementById('year').value, 10),
    rating: ratingRaw !== '' ? parseFloat(ratingRaw) : null,
  };
}

function fillForm(prod) {
  document.getElementById('title').value = prod.title || '';
  document.getElementById('type').value = prod.type || 'filme';
  document.getElementById('genre').value = prod.genre || '';
  document.getElementById('year').value = prod.year ?? '';
  document.getElementById('rating').value = prod.rating ?? '';
}

function resetForm() {
  editingId = null;
  document.getElementById('production-form').reset();
  document.getElementById('form-title').textContent = 'Adicionar produção';
  document.getElementById('cancel-edit-button').hidden = true;
  document.getElementById('search-results').innerHTML = '';
}

async function apiRequest(url, options) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Erro HTTP ${res.status}`);
  return data;
}

async function handleFormSubmit(event) {
  event.preventDefault();
  const prod = formValues();
  const error = validateLocal(prod);
  if (error) { showToast(error, 'error'); return; }
  try {
    if (mode === 'api') {
      if (editingId !== null) {
        await apiRequest(`/api/productions/${editingId}`, { method: 'PUT', body: JSON.stringify(prod) });
      } else {
        await apiRequest('/api/productions', { method: 'POST', body: JSON.stringify(prod) });
      }
      productions = await (await fetch('/api/productions')).json();
    } else if (editingId !== null) {
      const index = productions.findIndex((p) => p.id === editingId);
      if (index !== -1) productions[index] = { ...prod, id: editingId };
      saveLocal();
    } else {
      const nextId = productions.length === 0
        ? 1 : Math.max(...productions.map((p) => p.id)) + 1;
      productions.push({ ...prod, id: nextId });
      saveLocal();
    }
    showToast(editingId !== null ? 'Produção atualizada.' : 'Produção adicionada.');
    resetForm();
    renderProductions();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function startEdit(id) {
  const prod = productions.find((p) => p.id === id);
  if (!prod) return;
  editingId = id;
  fillForm(prod);
  document.getElementById('form-title').textContent = 'Editar produção';
  document.getElementById('cancel-edit-button').hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function handleDelete(id) {
  if (!confirm('Excluir esta produção?')) return;
  try {
    if (mode === 'api') {
      await apiRequest(`/api/productions/${id}`, { method: 'DELETE' });
      productions = await (await fetch('/api/productions')).json();
    } else {
      productions = productions.filter((p) => p.id !== id);
      saveLocal();
    }
    if (editingId === id) resetForm();
    renderProductions();
    showToast('Produção excluída.');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function searchTmdb() {
  const title = document.getElementById('title').value.trim();
  const resultsDiv = document.getElementById('search-results');
  if (!title) { showToast('Escreve primeiro um título para buscar.', 'warning'); return; }
  if (mode !== 'api') {
    resultsDiv.innerHTML = '<p class="muted">Busca TMDB indisponível na versão publicada: ' +
      'precisa da API a correr com a chave TMDB_API_KEY no servidor. ' +
      'Preenche os campos manualmente — nada é inventado aqui.</p>';
    return;
  }
  try {
    const results = await apiRequest(`/api/search-media?query=${encodeURIComponent(title)}`);
    if (!Array.isArray(results) || results.length === 0) {
      resultsDiv.innerHTML = '<p class="muted">O TMDB não devolveu resultados para esse título.</p>';
      return;
    }
    resultsDiv.innerHTML = results.slice(0, 8).map((media, index) => `
      <div class="media-option">
        ${media.poster ? `<img src="${escapeHtml(media.poster)}" alt="" loading="lazy">` : ''}
        <div class="grow">
          <strong>${escapeHtml(media.title)}</strong> (${escapeHtml(media.year ?? 'ano?')})
          <div class="muted">${escapeHtml(media.genre)} · ${media.type === 'serie' ? 'Série' : 'Filme'} · ★ ${media.rating ?? '—'}</div>
        </div>
        <button type="button" data-select="${index}">Usar</button>
      </div>`).join('');
    resultsDiv.querySelectorAll('[data-select]').forEach((btn) =>
      btn.addEventListener('click', () => {
        fillForm(results[Number(btn.dataset.select)]);
        resultsDiv.innerHTML = '';
        showToast('Campos preenchidos com dados do TMDB. Revê e guarda.');
      }));
  } catch (err) {
    resultsDiv.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('production-form').addEventListener('submit', handleFormSubmit);
  document.getElementById('auto-add-button').addEventListener('click', searchTmdb);
  document.getElementById('cancel-edit-button').addEventListener('click', resetForm);
  document.getElementById('search').addEventListener('input', renderProductions);
  document.getElementById('type-filter').addEventListener('change', renderProductions);
  detectMode();
});
