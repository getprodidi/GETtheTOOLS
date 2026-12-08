export default {
  "slug": "jwt-generator",
  "name": "JWT signer and verifier",
  "category": "developer",
  "description": "Create, sign and verify HS256, HS384 and HS512 JSON Web Tokens offline via WebCrypto.",
  "keywords": "jwt json web token sign verify hs256 hs384 hs512 hmac bearer auth",
  "text": true,
  "about": [
    "Signs custom JSON payloads locally using WebCrypto HMAC SHA-256, SHA-384, or SHA-512 secrets with a quick +1 hour expiration button.",
    "Also verifies existing HMAC JWT signatures against your shared secret completely offline so sensitive secrets stay in memory."
  ],
  "related": [
    "jwt-decoder",
    "hmac-generator",
    "base64-encoder"
  ]
};
