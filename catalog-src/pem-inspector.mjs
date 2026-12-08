export default {
  "slug": "pem-inspector",
  "name": "SSL certificate and PEM inspector",
  "category": "security",
  "description": "Parse X.509 certificates, CSRs and public keys locally via ASN.1 DER decoding.",
  "keywords": "ssl x509 certificate pem csr der asn1 public key fingerprint san validity",
  "accept": [
    ".pem",
    ".crt",
    ".cer",
    ".csr",
    ".der",
    ".pub",
    "text/*"
  ],
  "text": true,
  "about": [
    "Decodes Base64 PEM headers and ASN.1 DER TLV structures cleanly in pure JavaScript without transmitting keys or internal certificates.",
    "Extracts Subject, Issuer, Serial hex, Validity dates, Subject Alternative Names, Key algorithm OIDs, and SHA-256 fingerprint."
  ],
  "related": [
    "keypair-generator",
    "jwt-decoder",
    "hash-generator"
  ]
};
