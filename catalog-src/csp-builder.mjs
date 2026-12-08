export default {
  "slug": "csp-builder",
  "name": "Content-Security-Policy builder",
  "category": "security",
  "description": "Build and audit HTTP Content-Security-Policy directives for XSS protection.",
  "keywords": "csp content security policy header generator lint unsafe-inline security",
  "text": true,
  "about": [
    "Provides interactive inputs and presets for default-src, script-src, style-src, img-src, connect-src, frame-ancestors, and object-src directives.",
    "Lints parsed policies locally to flag missing fallbacks, wildcards, unsafe-inline, or unsafe-eval rules and outputs HTTP and meta header snippets."
  ],
  "related": [
    "sri-generator",
    "html-formatter",
    "pem-inspector"
  ]
};
