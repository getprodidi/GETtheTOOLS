export default {
  "slug": "conventional-commit",
  "name": "Commit & branch builder",
  "category": "developer",
  "description": "Format Conventional Commits v1.0 messages and matching Git branch names.",
  "keywords": "git conventional commit feat fix breaking branch name helper",
  "text": true,
  "about": [
    "Validates commit type, optional scope, breaking change indicators, body text, and issue footers while checking the 72-character subject budget.",
    "Outputs both the multi-line message, ready-to-run git commit command flags, and a clean kebab-case branch slug."
  ],
  "related": [
    "git-reference",
    "gitignore-generator",
    "github-url-parser"
  ]
};
