require('dotenv').config();

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

// Fail fast with a clear message if required secrets are missing, instead of
// crashing deep inside a request handler later.
['JWT_SECRET', 'MASTER_ENCRYPTION_KEY'].forEach((key) => {
  if (!process.env[key]) {
    console.error(
      `\nMissing required environment variable: ${key}\n` +
        'Copy .env.example to .env, then run "npm run generate-keys" and paste the ' +
        'generated values in. See README.md for details.\n'
    );
    process.exit(1);
  }
});

const authRoutes = require('./src/routes/auth.routes');
const vaultRoutes = require('./src/routes/vault.routes');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
      },
    },
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/vault', vaultRoutes);

// Fallback error handler so unexpected errors don't leak stack traces to clients.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`VaultKeep running at http://localhost:${PORT}`);
});
