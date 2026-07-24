const db = require('../db/database');
const { deriveUserKey, encrypt, decrypt } = require('../utils/crypto');

function toMetadata(row) {
  return {
    id: row.id,
    title: row.title,
    username: row.username,
    url: row.url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// GET /api/vault - list entries, secrets are NOT included in the list response
function list(req, res) {
  const rows = db
    .prepare('SELECT * FROM vault_items WHERE user_id = ? ORDER BY updated_at DESC')
    .all(req.userId);
  res.json(rows.map(toMetadata));
}

// GET /api/vault/:id/secret - decrypt and return the password + notes for one entry
function getSecret(req, res) {
  const row = db
    .prepare('SELECT * FROM vault_items WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.userId);

  if (!row) return res.status(404).json({ error: 'Entry not found.' });

  try {
    const key = deriveUserKey(req.userId);
    const password = decrypt(
      { ciphertext: row.password_ciphertext, iv: row.password_iv, authTag: row.password_auth_tag },
      key
    );
    const notes = row.notes_ciphertext
      ? decrypt({ ciphertext: row.notes_ciphertext, iv: row.notes_iv, authTag: row.notes_auth_tag }, key)
      : '';

    res.json({ password, notes });
  } catch (err) {
    res.status(500).json({ error: 'Could not decrypt this entry.' });
  }
}

// POST /api/vault - create a new entry
function create(req, res) {
  const { title, username, url, password, notes } = req.body || {};

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Title is required.' });
  }
  if (!password) {
    return res.status(400).json({ error: 'Password is required.' });
  }

  const key = deriveUserKey(req.userId);
  const encPassword = encrypt(password, key);
  const encNotes = notes ? encrypt(notes, key) : null;

  const info = db
    .prepare(
      `INSERT INTO vault_items
        (user_id, title, username, url, password_ciphertext, password_iv, password_auth_tag,
         notes_ciphertext, notes_iv, notes_auth_tag)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.userId,
      title.trim(),
      username || null,
      url || null,
      encPassword.ciphertext,
      encPassword.iv,
      encPassword.authTag,
      encNotes ? encNotes.ciphertext : null,
      encNotes ? encNotes.iv : null,
      encNotes ? encNotes.authTag : null
    );

  const row = db.prepare('SELECT * FROM vault_items WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(toMetadata(row));
}

// PUT /api/vault/:id - update an existing entry
function update(req, res) {
  const existing = db
    .prepare('SELECT * FROM vault_items WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Entry not found.' });

  const { title, username, url, password, notes } = req.body || {};
  if (title !== undefined && !title.trim()) {
    return res.status(400).json({ error: 'Title cannot be empty.' });
  }

  const key = deriveUserKey(req.userId);
  const fields = {
    title: title !== undefined ? title.trim() : existing.title,
    username: username !== undefined ? username : existing.username,
    url: url !== undefined ? url : existing.url,
  };

  let encPassword = {
    ciphertext: existing.password_ciphertext,
    iv: existing.password_iv,
    authTag: existing.password_auth_tag,
  };
  if (password) {
    encPassword = encrypt(password, key);
  }

  let encNotes = {
    ciphertext: existing.notes_ciphertext,
    iv: existing.notes_iv,
    authTag: existing.notes_auth_tag,
  };
  if (notes !== undefined) {
    encNotes = notes ? encrypt(notes, key) : { ciphertext: null, iv: null, authTag: null };
  }

  db.prepare(
    `UPDATE vault_items SET
       title = ?, username = ?, url = ?,
       password_ciphertext = ?, password_iv = ?, password_auth_tag = ?,
       notes_ciphertext = ?, notes_iv = ?, notes_auth_tag = ?,
       updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(
    fields.title,
    fields.username,
    fields.url,
    encPassword.ciphertext,
    encPassword.iv,
    encPassword.authTag,
    encNotes.ciphertext,
    encNotes.iv,
    encNotes.authTag,
    req.params.id,
    req.userId
  );

  const row = db.prepare('SELECT * FROM vault_items WHERE id = ?').get(req.params.id);
  res.json(toMetadata(row));
}

// DELETE /api/vault/:id
function remove(req, res) {
  const result = db
    .prepare('DELETE FROM vault_items WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.userId);

  if (result.changes === 0) return res.status(404).json({ error: 'Entry not found.' });
  res.status(204).end();
}

module.exports = { list, getSecret, create, update, remove };
