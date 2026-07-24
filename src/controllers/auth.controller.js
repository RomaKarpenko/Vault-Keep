const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/database');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SALT_ROUNDS = 12;

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 12 * 60 * 60 * 1000, // 12h, mirrors JWT_EXPIRES_IN default
});

function issueSession(res, user) {
  const token = jwt.sign(
    { sub: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );
  res.cookie('session', token, cookieOptions());
}

function register(req, res) {
  const { email, password, name } = req.body || {};

  if (!email || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Please provide your name.' });
  }
  if (!password || password.length < 10) {
    return res.status(400).json({ error: 'Password must be at least 10 characters long.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) {
    return res.status(409).json({ error: 'An account with that email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(password, SALT_ROUNDS);
  const info = db
    .prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)')
    .run(email.toLowerCase(), name.trim(), passwordHash);

  const user = { id: info.lastInsertRowid, email: email.toLowerCase() };
  issueSession(res, user);
  res.status(201).json({ id: user.id, email: user.email, name: name.trim() });
}

function login(req, res) {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }

  issueSession(res, user);
  res.json({ id: user.id, email: user.email, name: user.name });
}

function logout(req, res) {
  res.clearCookie('session', cookieOptions());
  res.status(204).end();
}

function me(req, res) {
  const user = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json(user);
}

module.exports = { register, login, logout, me };
