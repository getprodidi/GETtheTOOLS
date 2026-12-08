export default {
  "slug": "json-to-sql",
  "name": "JSON and CSV to SQL INSERT",
  "category": "data",
  "description": "Generate SQL CREATE TABLE and escaped INSERT INTO statements from JSON or CSV.",
  "keywords": "sql insert create table json csv postgres mysql sqlite mssql database seed",
  "accept": [
    ".json",
    ".csv",
    ".tsv",
    "application/json",
    "text/*"
  ],
  "text": true,
  "about": [
    "Parses either a JSON array of objects or delimited CSV data and writes properly quoted identifiers and escaped SQL literals.",
    "Supports PostgreSQL, MySQL, SQLite, and SQL Server syntax with configurable batch row counts and optional schema inference."
  ],
  "related": [
    "sql-formatter",
    "csv-to-json",
    "mock-data-generator"
  ]
};
