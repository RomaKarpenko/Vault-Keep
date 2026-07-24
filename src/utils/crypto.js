const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // recommended IV length for GCM

let cachedMasterKey = null;

/**
 * Reads and validates the root master key from the environment.
 * This key is never written to the database - it must live in the
 * server's environment (or a secrets manager) only.
 */
function getMasterKey() {
  if (cachedMasterKey) return cachedMasterKey;

  const hex = process.env.MASTER_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error(
      'MASTER_ENCRYPTION_KEY is missing or invalid. It must be a 64-character hex string ' +
        '(32 bytes). Run "npm run generate-keys" and add it to your .env file.'
    );
  }
  cachedMasterKey = Buffer.from(hex, 'hex');
  return cachedMasterKey;
}

/**
 * Derives a unique 32-byte encryption key for a given user from the master
 * key, using HKDF. The per-user key is never stored anywhere - it is
 * recomputed on demand from the master key + user id.
 */
function deriveUserKey(userId) {
  const masterKey = getMasterKey();
  const derived = crypto.hkdfSync(
    'sha256',
    masterKey,
    Buffer.from(`user:${userId}`), // salt
    Buffer.from('vaultkeep-secret-encryption'), // info/context label
    32
  );
  return Buffer.from(derived);
}

/**
 * Encrypts a UTF-8 string with AES-256-GCM.
 * Returns base64 ciphertext, iv and auth tag, all needed to decrypt later.
 */
function encrypt(plaintext, key) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

/**
 * Decrypts a value produced by encrypt(). Throws if the auth tag does not
 * match, which means the ciphertext (or key) is wrong or was tampered with.
 */
function decrypt({ ciphertext, iv, authTag }, key) {
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(authTag, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}

module.exports = { deriveUserKey, encrypt, decrypt };
