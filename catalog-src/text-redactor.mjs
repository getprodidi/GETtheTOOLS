export default {
  "slug": "text-redactor",
  "name": "PII text redactor",
  "category": "text",
  "description": "Detect and mask email addresses, phones, card numbers, IPv4 addresses and custom keywords.",
  "keywords": "redact pii mask email phone ip credit card logs privacy clean share",
  "accept": [
    ".txt",
    ".log",
    ".csv",
    "text/*"
  ],
  "text": true,
  "about": [
    "Scans support tickets, logs, and notes locally to replace emails, telephone numbers, credit-card digit groups, IPs, URLs, and custom words with clean masks.",
    "Nothing leaves browser memory, making it safe for sanitizing screenshots or logs before filing bug reports."
  ],
  "related": [
    "text-extractor",
    "extract-emails",
    "text-cleaner"
  ]
};
