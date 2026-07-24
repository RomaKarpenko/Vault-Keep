/**
 * Prints two fresh random secrets to paste into your .env file:
 *   - JWT_SECRET: signs login session tokens
 *   - MASTER_ENCRYPTION_KEY: root key used to derive per-user vault encryption keys
 *
 * Run with: npm run generate-keys
 */
const crypto = require('crypto');

const jwtSecret = crypto.randomBytes(48).toString('hex');
const masterKey = crypto.randomBytes(32).toString('hex');

console.log('Add these lines to your .env file:\n');
console.log(`JWT_SECRET=${jwtSecret}`);
console.log(`MASTER_ENCRYPTION_KEY=${masterKey}`);
console.log('\nKeep these secret. Do not commit them to version control.');
