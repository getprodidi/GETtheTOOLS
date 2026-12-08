export default {
  "slug": "encrypt-file",
  "name": "Encrypt and decrypt file (AES-256-GCM)",
  "category": "files",
  "description": "Password-lock any file into an AES-256-GCM container (.enc) and decrypt it offline.",
  "keywords": "encrypt decrypt file aes-256-gcm pbkdf2 password secure locker .enc",
  "accept": [
    "*/*",
    ".enc"
  ],
  "about": [
    "Derives a 256-bit AES-GCM key from your passphrase via PBKDF2-SHA256 (150,000 iterations) with fresh random 16-byte salt and 12-byte IV per file.",
    "Stores the original filename inside an authenticated container so decryption verifies tamper integrity and restores the exact file name and bytes."
  ],
  "related": [
    "text-encryptor",
    "file-checksum",
    "password-generator"
  ]
};
