let entries = [];
const revealedCache = new Map(); // id -> { password, notes } fetched from the server

const ledgerContainer = document.getElementById('ledger-container');
const searchInput = document.getElementById('search-input');
const modalBackdrop = document.getElementById('modal-backdrop');
const entryForm = document.getElementById('entry-form');
const toastEl = document.getElementById('toast');

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('visible');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove('visible'), 2400);
}

function showModalError(message) {
  const el = document.getElementById('modal-error');
  el.textContent = message;
  el.classList.add('visible');
}

function clearModalError() {
  const el = document.getElementById('modal-error');
  el.classList.remove('visible');
}

async function init() {
  try {
    const user = await api('/api/auth/me');
    document.getElementById('user-name').textContent = user.name;
  } catch (_) {
    window.location.href = '/index.html';
    return;
  }
  await loadEntries();
}

async function loadEntries() {
  entries = await api('/api/vault');
  revealedCache.clear();
  render(searchInput.value);
}

function render(filterText) {
  const query = (filterText || '').trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (!query) return true;
    return (
      e.title.toLowerCase().includes(query) ||
      (e.username || '').toLowerCase().includes(query)
    );
  });

  ledgerContainer.innerHTML = '';

  if (filtered.length === 0) {
    ledgerContainer.appendChild(buildEmptyState(entries.length === 0));
    return;
  }

  const ledger = document.createElement('div');
  ledger.className = 'ledger';
  filtered.forEach((entry) => ledger.appendChild(buildRow(entry)));
  ledgerContainer.appendChild(ledger);
}

function buildEmptyState(noEntriesAtAll) {
  const wrap = document.createElement('div');
  wrap.className = 'ledger empty-state';
  const h3 = document.createElement('h3');
  h3.textContent = noEntriesAtAll ? 'Сховище порожнє' : 'Нічого не знайдено';
  const p = document.createElement('p');
  p.textContent = noEntriesAtAll
    ? 'Додайте перший запис, щоб почати зберігати паролі.'
    : 'Спробуйте інший пошуковий запит.';
  wrap.appendChild(h3);
  wrap.appendChild(p);
  if (noEntriesAtAll) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary btn-auto';
    btn.textContent = '+ Додати запис';
    btn.addEventListener('click', () => openModal('create'));
    wrap.appendChild(btn);
  }
  return wrap;
}

function buildRow(entry) {
  const row = document.createElement('div');
  row.className = 'ledger-row';
  row.dataset.id = entry.id;

  // Title (click to edit)
  const titleDiv = document.createElement('div');
  titleDiv.className = 'entry-title';
  const titleLink = document.createElement('a');
  titleLink.href = '#';
  titleLink.textContent = entry.title;
  titleLink.addEventListener('click', (e) => {
    e.preventDefault();
    openModal('edit', entry);
  });
  titleDiv.appendChild(titleLink);

  // Username (копіювання при натисканні)
  const userDiv = document.createElement('div');
  userDiv.className = 'entry-username';
  if (entry.username && entry.username.trim()) {
    userDiv.textContent = entry.username;
    userDiv.title = 'Натисніть, щоб скопіювати логін';
    userDiv.style.cursor = 'pointer';
    userDiv.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(entry.username);
        showToast('Логін / email скопійовано.');
      } catch (_) {
        showToast('Не вдалося скопіювати логін.');
      }
    });
  } else {
    userDiv.textContent = '—';
  }

  // Secret (masked password + reveal/copy)
  const secretDiv = document.createElement('div');
  secretDiv.className = 'entry-secret';
  const dots = document.createElement('span');
  dots.className = 'dots';
  dots.textContent = '••••••••••';
  secretDiv.appendChild(dots);

  const revealBtn = document.createElement('button');
  revealBtn.type = 'button';
  revealBtn.className = 'btn-icon';
  revealBtn.title = 'Показати пароль';
  revealBtn.textContent = '👁';
  revealBtn.addEventListener('click', () => toggleReveal(entry.id, dots, revealBtn));
  secretDiv.appendChild(revealBtn);

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn-icon';
  copyBtn.title = 'Скопіювати пароль';
  copyBtn.textContent = '⧉';
  copyBtn.addEventListener('click', () => copyPassword(entry.id));
  secretDiv.appendChild(copyBtn);

  // Actions
  const actionsDiv = document.createElement('div');
  actionsDiv.className = 'entry-actions';

  // Кнопка-посилання "Відвідати сайт" (якщо заповнений URL)
  if (entry.url && entry.url.trim()) {
    const siteLink = document.createElement('a');
    let formattedUrl = entry.url.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = 'https://' + formattedUrl;
    }
    siteLink.href = formattedUrl;
    siteLink.target = '_blank';
    siteLink.rel = 'noopener noreferrer';
    siteLink.className = 'btn-icon';
    siteLink.title = 'Відвідати сайт';
    siteLink.textContent = '🔗 Відвідати сайт';
    actionsDiv.appendChild(siteLink);
  }

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn-icon';
  editBtn.title = 'Редагувати';
  editBtn.textContent = '✎';
  editBtn.addEventListener('click', () => openModal('edit', entry));
  actionsDiv.appendChild(editBtn);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn-danger-text';
  deleteBtn.title = 'Видалити';
  deleteBtn.textContent = '🗑';
  deleteBtn.addEventListener('click', () => deleteEntry(entry.id));
  actionsDiv.appendChild(deleteBtn);

  row.appendChild(titleDiv);
  row.appendChild(userDiv);
  row.appendChild(secretDiv);
  row.appendChild(actionsDiv);
  return row;
}

async function fetchSecret(id) {
  if (revealedCache.has(id)) return revealedCache.get(id);
  const secret = await api(`/api/vault/${id}/secret`);
  revealedCache.set(id, secret);
  return secret;
}

async function toggleReveal(id, dotsEl, btn) {
  const isRevealed = btn.dataset.revealed === 'true';
  if (isRevealed) {
    dotsEl.textContent = '••••••••••';
    btn.dataset.revealed = 'false';
    btn.title = 'Показати пароль';
    return;
  }
  try {
    const secret = await fetchSecret(id);
    dotsEl.textContent = secret.password;
    btn.dataset.revealed = 'true';
    btn.title = 'Приховати пароль';
  } catch (err) {
    showToast('Не вдалося розшифрувати запис.');
  }
}

async function copyPassword(id) {
  try {
    const secret = await fetchSecret(id);
    await navigator.clipboard.writeText(secret.password);
    showToast('Пароль скопійовано. Буфер обміну очиститься через 20 с.');
    setTimeout(async () => {
      try {
        const current = await navigator.clipboard.readText();
        if (current === secret.password) await navigator.clipboard.writeText('');
      } catch (_) {
        // Clipboard read permission may be unavailable - safe to ignore.
      }
    }, 20000);
  } catch (err) {
    showToast('Не вдалося скопіювати пароль.');
  }
}

async function deleteEntry(id) {
  if (!confirm('Видалити цей запис? Дію не можна скасувати.')) return;
  try {
    await api(`/api/vault/${id}`, { method: 'DELETE' });
    showToast('Запис видалено.');
    await loadEntries();
  } catch (err) {
    showToast(err.message);
  }
}

function openModal(mode, entry) {
  clearModalError();
  entryForm.reset();
  document.getElementById('entry-id').value = '';
  document.getElementById('password-hint').classList.add('hidden');

  if (mode === 'create') {
    document.getElementById('modal-title').textContent = 'Новий запис';
  } else {
    document.getElementById('modal-title').textContent = 'Редагувати запис';
    document.getElementById('entry-id').value = entry.id;
    document.getElementById('entry-title').value = entry.title;
    document.getElementById('entry-username').value = entry.username || '';
    document.getElementById('entry-url').value = entry.url || '';
    document.getElementById('password-hint').classList.remove('hidden');

    // Pre-fill notes (and leave password blank so it isn't re-displayed unnecessarily).
    fetchSecret(entry.id)
      .then((secret) => {
        document.getElementById('entry-notes').value = secret.notes || '';
      })
      .catch(() => {});
  }

  modalBackdrop.classList.add('open');
  document.getElementById('entry-title').focus();
}

function closeModal() {
  modalBackdrop.classList.remove('open');
}

document.getElementById('add-entry-btn').addEventListener('click', () => openModal('create'));
document.getElementById('cancel-modal-btn').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

document.getElementById('toggle-password-visibility').addEventListener('click', () => {
  const input = document.getElementById('entry-password');
  input.type = input.type === 'password' ? 'text' : 'password';
});

document.getElementById('generate-password-btn').addEventListener('click', () => {
  const input = document.getElementById('entry-password');
  input.value = generatePassword(20);
  input.type = 'text';
});

function generatePassword(length) {
  const charset =
    'abcdefghijkmnopqrstuvwxyz' +
    'ABCDEFGHJKLMNPQRSTUVWXYZ' +
    '23456789' +
    '!@#$%^&*()-_=+[]{}';
  const bytes = new Uint32Array(length);
  window.crypto.getRandomValues(bytes);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += charset[bytes[i] % charset.length];
  }
  return result;
}

entryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearModalError();

  const id = document.getElementById('entry-id').value;
  const payload = {
    title: document.getElementById('entry-title').value.trim(),
    username: document.getElementById('entry-username').value.trim(),
    url: document.getElementById('entry-url').value.trim(),
    notes: document.getElementById('entry-notes').value,
  };
  const password = document.getElementById('entry-password').value;
  if (password) payload.password = password;

  try {
    if (id) {
      await api(`/api/vault/${id}`, { method: 'PUT', body: payload });
      showToast('Зміни збережено.');
    } else {
      if (!password) {
        showModalError('Пароль обов’язковий для нового запису.');
        return;
      }
      payload.password = password;
      await api('/api/vault', { method: 'POST', body: payload });
      showToast('Запис додано.');
    }
    closeModal();
    await loadEntries();
  } catch (err) {
    showModalError(err.message);
  }
});

searchInput.addEventListener('input', () => render(searchInput.value));

document.getElementById('logout-btn').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch (_) {}
  window.location.href = '/index.html';
});

init();