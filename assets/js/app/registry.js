// The catalog of tools and categories. Pure data: imported by the browser app and by the
// page generator, so it must not touch the DOM.
import { EXTRA_TOOLS } from './catalog-extra.js?v=637';
export const SITE = {
  name: 'GETtheTOOLS',
  mark: 'GET',
  mid: 'the',
  rest: 'TOOLS',
  lede: 'Everyday tools for files and text, collected in one place. Everything runs in this browser, so nothing you open here is uploaded.',
  description: 'A local toolbox of browser-only tools for images, PDFs, CSV and JSON, text, files and more. Nothing is uploaded.',
  origin: 'https://gettools.my.id',
  donateUrl: 'https://tako.id/prodidi',
  linkedinUrl: 'https://www.linkedin.com/in/bagusmegasetiawan/',
  githubUrl: 'https://github.com/getprodidi',
};

export const CATEGORIES = [
  { slug: 'images', name: 'Images', icon: 'image', blurb: 'Compress, convert, crop and edit pictures without leaving the browser.' },
  { slug: 'pdf', name: 'PDF', icon: 'fileText', blurb: 'Merge, split, compress and rearrange PDF pages locally.' },
  { slug: 'data', name: 'Data', icon: 'table', blurb: 'Clean up spreadsheets and move data between CSV, JSON and YAML.' },
  { slug: 'developer', name: 'Developer', icon: 'code', blurb: 'Formatters, encoders and calculators for everyday programming.' },
  { slug: 'text', name: 'Text', icon: 'type', blurb: 'Count, clean, convert and rearrange plain text.' },
  { slug: 'design', name: 'Design', icon: 'palette', blurb: 'Colors, gradients and CSS generators for interface work.' },
  { slug: 'files', name: 'Files', icon: 'folder', blurb: 'Pack, unpack, inspect and rename files.' },
  { slug: 'utilities', name: 'Utilities', icon: 'wrench', blurb: 'Converters and calculators for daily questions.' },
  { slug: 'business', name: 'Business', icon: 'briefcase', blurb: 'Invoices, percentages, tips and loan figures.' },
  { slug: 'social', name: 'Social', icon: 'message', blurb: 'Counters, links and images sized for social posts.' },
  { slug: 'security', name: 'Security', icon: 'shield', blurb: 'Passwords, hashes and checks that stay on your device.' },
  { slug: 'media', name: 'Media', icon: 'film', blurb: 'Trim, record and convert audio and video.' },
];

// accept: MIME patterns (may end with *) and file extensions starting with a dot.
// text: the tool can accept pasted text from the home page.
const tool = (slug, name, category, description, extra = {}) => (
  { slug, name, category, description, module: slug, ...extra }
);

export const CORE_TOOLS = [
  tool('photo-editor', 'Photo editor', 'images', 'Crop, adjust light and color, apply filters, draw, add text or image layers, frame, and export.', {
    keywords: 'crop rotate flip perspective brightness contrast exposure saturation vibrance filter text brush layers frame polaroid edit photo',
    accept: ['image/*'],
    about: [
      'Non-destructive studio workspace with 13 light, color, detail, and effect sliders, 12 color filters with live previews, crop/straighten/perspective controls, and layered text, shapes, arrows, brush strokes, and image overlays.',
      'Zoom and pan interactively, undo or redo step by step, and export at custom dimensions as PNG, JPEG, or WebP without uploading your photo.',
    ],
    related: ['screenshot-studio', 'image-compress', 'image-convert', 'image-resizer'],
  }),
  tool('image-compress', 'Image compressor', 'images', 'Shrink image file sizes by lowering quality and dimensions.', {
    keywords: 'reduce size optimize jpg jpeg png webp compress photo smaller',
    accept: ['image/*'],
    about: [
      'Each picture is redrawn at the size you allow and re-encoded at the quality you choose. Lower quality and smaller dimensions both reduce file size, and the list shows the before and after size of every file so you can judge the trade-off.',
      'PNG is a lossless format, so the quality slider has no effect on it. To shrink a PNG, convert it to WebP or JPEG, or reduce its dimensions.',
    ],
    related: ['image-convert', 'image-resizer', 'photo-editor'],
  }),
  tool('image-convert', 'Image converter', 'images', 'Convert images between PNG, JPEG and WebP.', {
    keywords: 'png jpg jpeg webp convert change format picture',
    accept: ['image/*'],
    about: [
      'Pictures are decoded and re-encoded by the browser itself. PNG keeps transparency, JPEG is smaller for photos but has no transparency, and WebP is supported by current browsers and most apps.',
      'Animated GIFs contribute only their first frame. SVG files are drawn at the size declared in the file.',
    ],
    related: ['image-compress', 'image-resizer', 'image-to-base64'],
  }),
  tool('pdf-merge', 'Merge PDFs', 'pdf', 'Join several PDFs into one file, in the order you arrange them.', {
    keywords: 'combine join append concatenate pdf',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Pages are copied from each source file into a new document in the order shown in the list, so the result keeps the original text, links and image quality. No page is redrawn.',
      'Password-protected PDFs cannot be opened here. Unlock the file first, then merge it.',
    ],
    related: ['pdf-split', 'pdf-compress', 'pdf-reorder-pages', 'pdf-page-remover'],
  }),
  tool('pdf-split', 'Split a PDF', 'pdf', 'Extract pages or ranges from a PDF into separate files.', {
    keywords: 'extract separate pages ranges cut divide pdf',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Pick single pages with the checkboxes, type ranges such as 1-3, 7, 10-12, or divide the file into equal parts. Each selection becomes its own PDF with the original pages copied across unchanged.',
      'When a split produces several files they are packed into one ZIP download.',
    ],
    related: ['pdf-merge', 'pdf-page-remover', 'pdf-reorder-pages'],
  }),
  tool('pdf-compress', 'Compress a PDF', 'pdf', 'Make a PDF smaller by redrawing its pages at a lower resolution.', {
    keywords: 'reduce size shrink optimize pdf smaller',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Every page is redrawn as an image at the resolution you pick and rebuilt into a new PDF. This shrinks scanned documents and image-heavy files the most.',
      'The trade-off is that text in the compressed copy can no longer be selected or searched, so keep the resolution at 1.5 or higher for text-heavy files. The before and after sizes are shown before you download.',
    ],
    related: ['pdf-merge', 'pdf-split', 'image-compress'],
  }),
  tool('csv-studio', 'CSV studio', 'data', 'Open a CSV file, sort, filter and reshape it, then save it as CSV, JSON, Markdown or HTML.', {
    keywords: 'spreadsheet delimiter semicolon tab transpose dedupe sort filter tsv',
    accept: ['.csv', '.tsv', '.txt', 'text/*'],
    text: true,
    about: [
      'The delimiter is detected automatically and can be overridden, so comma, semicolon, tab and pipe separated files all open. Sort, filter, edit cells, transpose and remove duplicates, then export in the format you need.',
      'Large files are shown one page at a time to keep the browser responsive. Exports always include every row.',
    ],
    related: ['csv-to-json', 'json-to-csv', 'json-formatter'],
  }),
  tool('csv-to-json', 'CSV to JSON', 'data', 'Convert CSV to JSON, as a list of objects or a list of rows.', {
    keywords: 'convert delimiter header rows objects arrays spreadsheet',
    accept: ['.csv', '.tsv', '.txt', 'text/*'],
    text: true,
    about: [
      'The delimiter is found automatically (comma, semicolon, tab or pipe) and can be chosen by hand. With a header row, each line becomes an object keyed by the column names; without one, the columns are named column1, column2 and so on.',
      'Every value stays a string unless "Read numbers" is on, which turns numbers, true and false into values and empty cells into null.',
    ],
    related: ['json-to-csv', 'csv-studio', 'yaml-json-converter'],
  }),
  tool('json-to-csv', 'JSON to CSV', 'data', 'Turn JSON into CSV that opens in a spreadsheet.', {
    keywords: 'convert export spreadsheet delimiter table rows objects',
    accept: ['.json', 'application/json', 'text/*'],
    text: true,
    about: [
      'An array of objects becomes one row per object, with a column for every key that appears anywhere. A single object becomes one row, and an array of arrays keeps its shape. Nested objects and lists are written as JSON text in their cell.',
      'Quoted fields, line breaks inside a field and doubled quotes are written by the CSV rules, so spreadsheet programs read the file back correctly.',
    ],
    related: ['csv-to-json', 'csv-studio', 'json-formatter'],
  }),
  tool('yaml-json-converter', 'YAML ↔ JSON', 'data', 'Convert between YAML and JSON in both directions.', {
    keywords: 'convert yaml yml config indentation parse serialize',
    accept: ['.yaml', '.yml', '.json', 'application/json', 'text/*'],
    text: true,
    about: [
      'YAML becomes JSON with two-space indentation. A file holding several documents (separated by ---) becomes a JSON list. JSON becomes YAML with lists written with dashes and long strings wrapped at 120 characters.',
      'Dates in YAML such as 2024-01-15 are read as dates and written as ISO strings in JSON. An indentation mistake is reported with its line and column.',
    ],
    related: ['json-formatter', 'csv-to-json', 'json-to-csv'],
  }),
  tool('json-formatter', 'JSON formatter', 'developer', 'Format, validate and minify JSON, with the exact position of any error.', {
    keywords: 'prettify beautify validate lint minify parse javascript object notation',
    accept: ['.json', 'application/json', 'text/*'],
    text: true,
    about: [
      'Valid JSON is re-indented with two spaces, four spaces or tabs, or reduced to a single line. Keys can be sorted alphabetically to make two files easier to compare.',
      'If the text is not valid JSON, the position of the first error is reported with the line and column highlighted.',
    ],
    related: ['csv-studio', 'yaml-json-converter', 'word-counter'],
  }),
  tool('base64-encoder', 'Base64 encoder', 'developer', 'Encode text to Base64 or decode Base64 back to text.', {
    keywords: 'decode encode binary data url safe padding convert',
    accept: ['.txt', '.json', 'text/*'],
    text: true,
    about: [
      'Encoding uses UTF-8, so accented letters, symbols and non-Latin scripts survive the round trip. With the URL-safe alphabet, + and / become - and _ and the padding is left off, as URLs and JSON Web Tokens expect.',
      'Decoding accepts either alphabet, with or without padding, and ignores line breaks. If the bytes are not valid text, they are shown one byte per character and a note says so.',
    ],
    related: ['url-encoder', 'html-entities', 'jwt-decoder'],
  }),
  tool('url-encoder', 'URL encoder', 'developer', 'Percent-encode text for URLs, or decode it back.', {
    keywords: 'percent encoding uri query string escape decode urlencode',
    accept: ['.txt', 'text/*'],
    text: true,
    about: [
      'Encode a value to make it safe inside a query string: spaces become %20 and characters such as &, = and ? are escaped. Encode a whole address to keep its : / ? & = structure readable while escaping spaces and other unsafe characters.',
      'Decoding reverses the same choice. A % that is not followed by two hexadecimal digits is reported rather than silently changed.',
    ],
    related: ['base64-encoder', 'html-entities', 'slugify'],
  }),
  tool('html-entities', 'HTML entities', 'developer', 'Escape text for HTML, or turn entities back into characters.', {
    keywords: 'escape unescape encode decode amp lt gt quot nbsp special characters',
    accept: ['.txt', '.html', '.htm', 'text/*'],
    text: true,
    about: [
      'Escaping writes & < > " and \' as entities, which is what makes text safe inside a page or an attribute. With the second option on, characters outside ASCII such as é and ✓ are written as numeric entities too, which some older email programs need.',
      'Decoding handles the named entities from HTML 4, such as &nbsp; and &copy;, as well as numeric ones like &#169; and &#x1F600;. A name it does not know is left untouched.',
    ],
    related: ['url-encoder', 'markdown-previewer', 'base64-encoder'],
  }),
  tool('uuid-generator', 'UUID generator', 'developer', 'Generate UUIDs: random version 4 or time-ordered version 7, one or many at a time.', {
    keywords: 'guid unique identifier id random v4 v7',
    about: [
      'Up to 500 IDs can be made at once, one per line, ready to copy. Version 4 is random and version 7 starts with the creation time in milliseconds, so it sorts by age. Both come from the browser\'s cryptographic random source.',
      'Dashes can be removed for a 32-character form and letters can be capitalized, as some databases and systems require.',
    ],
    related: ['random-string-generator', 'password-generator', 'number-base-converter'],
  }),
  tool('regex-tester', 'Regex tester', 'developer', 'Test a regular expression against text and see every match highlighted.', {
    keywords: 'regular expression pattern match replace test flags regexp',
    accept: ['.txt', '.log', 'text/*'],
    text: true,
    about: [
      'Matches are highlighted in the text and listed with their position and captured groups, including named groups. The flags g, i, m, s and u are the standard JavaScript ones; without g only the first match is found.',
      'Patterns run in a background worker and are stopped after 1.5 seconds if heavy backtracking keeps them busy, so the page stays responsive. The result field shows the text after replacing each match with your replacement, where $1 and $<name> stand for captured groups.',
    ],
    related: ['find-and-replace', 'slugify', 'json-formatter'],
  }),
  tool('timestamp-converter', 'Timestamp converter', 'developer', 'Convert between Unix timestamps and readable dates, and see the time in cities around the world.', {
    keywords: 'unix epoch seconds milliseconds utc iso datetime timezone world clock',
    text: true,
    about: [
      'A number is read as seconds or as milliseconds according to its size, and a date such as 2024-01-15 10:30 is read in this device\'s time zone. The result gives both timestamps, local time, UTC, the ISO form and how long ago or until it is.',
      'The table shows the same moment in cities around the world with each zone\'s offset from UTC on that date, so daylight-saving time is accounted for.',
    ],
    related: ['date-calculator', 'duration-calculator', 'unit-converter'],
  }),
  tool('number-base-converter', 'Number base converter', 'developer', 'Convert numbers between binary, octal, decimal, hexadecimal and any base from 2 to 36.', {
    keywords: 'binary octal decimal hexadecimal hex radix base 2 8 10 16 convert',
    text: true,
    about: [
      'The number is read in the base you choose and written in the common bases at once, plus one more of your choice. Letters stand for values above 9, up to z for 35, so the same tool reads hex, base32 and base36.',
      'Fractions are converted as well, to about 24 digits in the target base, and very large integers are exact because the arithmetic is done on whole numbers of unlimited size.',
    ],
    related: ['unit-converter', 'timestamp-converter', 'uuid-generator'],
  }),
  tool('jwt-decoder', 'JWT decoder', 'developer', 'Read the header and payload of a JSON Web Token.', {
    keywords: 'jwt token claims payload exp iat decode inspect json web token',
    accept: ['.txt', '.jwt', 'text/*'],
    text: true,
    about: [
      'A JWT is three Base64 parts joined by dots. The first two are JSON: the header names the algorithm and the payload carries the claims. Both are shown formatted, and common claims such as exp, iat and sub get a plain reading, with expired tokens flagged.',
      'Decoding reads what the token says about itself. The signature is not checked, so this cannot tell a genuine token from a forged one; use the server or library that issued it for that.',
    ],
    related: ['base64-encoder', 'json-formatter', 'hash-generator'],
  }),
  tool('password-generator', 'Password generator', 'security', 'Create random passwords and passphrases with the browser\'s secure random source.', {
    keywords: 'random secure strong passphrase characters symbols',
    about: [
      'Characters come from the browser\'s cryptographic random source, with rejection sampling so that no character is more likely than any other. Avoiding look-alike characters such as 0 and O makes passwords easier to read aloud.',
      'Passphrases are picked from a built-in word list. The entropy figure is an estimate of how many random choices were made, not a guarantee of strength.',
    ],
    related: ['password-strength-checker', 'random-string-generator', 'hash-generator'],
  }),
  tool('unit-converter', 'Unit converter', 'utilities', 'Convert between length, weight, temperature, data, speed and other units.', {
    keywords: 'length weight mass temperature celsius fahrenheit km miles kg pounds bytes money',
    about: [
      'Conversions use exact definitions where they exist, such as 1 inch = 25.4 mm, and rounded values for historical units. Results are rounded for display only; the table uses the full-precision value.',
      'Data storage offers both decimal units (KB = 1000 bytes) and binary units (KiB = 1024 bytes), since both are in common use.',
    ],
    related: ['number-base-converter', 'duration-calculator', 'date-calculator', 'timestamp-converter'],
  }),
  tool('zip-maker', 'ZIP maker', 'files', 'Pack files and whole folders into a single ZIP archive.', {
    keywords: 'archive compress zip bundle folder create',
    accept: ['*/*'],
    about: [
      'Files and whole folders can be dropped together. Folder structure is kept inside the archive, and each file is stored or deflated according to the compression level you choose.',
      'The archive is assembled in memory. For several gigabytes of files, use a desktop archive program instead.',
    ],
    related: ['unzip-extractor', 'file-checksum', 'batch-file-renamer'],
  }),
  tool('word-counter', 'Word counter', 'text', 'Count words, characters, sentences and paragraphs, with reading time.', {
    keywords: 'count characters letters sentences paragraphs reading time text length',
    text: true,
    accept: ['.txt', '.md', 'text/*'],
    about: [
      'Counts update as you type. A word is any run of characters separated by spaces, a sentence ends at a period, question mark or exclamation mark, and a paragraph is a block of text separated by a blank line.',
      'Reading time assumes 200 words per minute and speaking time 130 words per minute, which are common averages. Adjust for your own pace.',
    ],
    related: ['case-converter', 'find-and-replace', 'sort-lines'],
  }),
  tool('case-converter', 'Case converter', 'text', 'Change text between UPPER CASE, lowercase, Title Case, camelCase, snake_case and more.', {
    keywords: 'uppercase lowercase capitalize title sentence camel pascal snake kebab constant transform',
    accept: ['.txt', '.md', 'text/*'],
    text: true,
    about: [
      'The result follows the text as you type. camelCase, PascalCase, snake_case, kebab-case and CONSTANT_CASE split the text into words first, so "total order amount" and "totalOrderAmount" give the same result.',
      'Title Case keeps a word after an apostrophe lowercase, so "don\'t" becomes "Don\'t", and Sentence case leaves decimal points such as 3.5 alone.',
    ],
    related: ['slugify', 'sort-lines', 'word-counter'],
  }),
  tool('slugify', 'Slugify', 'text', 'Turn titles into clean web addresses such as "10-tips-for-better-sleep".', {
    keywords: 'url seo permalink dash hyphen web address clean kebab',
    accept: ['.txt', 'text/*'],
    text: true,
    about: [
      'Accents are replaced by their plain letters (é becomes e), everything is lowercased, and runs of any other characters become a single separator. One line of input makes one slug, so a list of titles can be converted at once.',
      'The separator can be a dash, an underscore or a dot. Nothing else is removed: words such as "for" and "the" stay in the slug.',
    ],
    related: ['case-converter', 'url-encoder', 'word-counter'],
  }),
  tool('sort-lines', 'Sort lines', 'text', 'Sort lines alphabetically, by length, in reverse or at random, and remove duplicates.', {
    keywords: 'alphabetize arrange order unique dedupe shuffle reverse longest shortest natural',
    accept: ['.txt', '.csv', 'text/*'],
    text: true,
    about: [
      'Sorting follows the language of this browser, so accented letters land where expected, and with natural order on, "file2" comes before "file10". Duplicate lines can be removed at the same time, keeping the first copy.',
      'Random order comes from the browser\'s secure random source, so it is a fair way to shuffle a list.',
    ],
    related: ['duplicate-line-remover', 'find-and-replace', 'case-converter'],
  }),
  tool('find-and-replace', 'Find and replace', 'text', 'Replace every occurrence of a word or a pattern in a block of text.', {
    keywords: 'search substitute regex regular expression swap match',
    accept: ['.txt', '.md', 'text/*'],
    text: true,
    about: [
      'Plain-text mode finds the text exactly as typed and inserts the replacement literally, so dollar signs are just dollar signs. Letter case can be ignored, and "whole words only" leaves the "cat" inside "category" alone.',
      'Regular-expression mode accepts a JavaScript pattern. In the replacement, $1 inserts the first captured group and $<name> a named one. An invalid pattern is reported with the browser\'s reason.',
    ],
    related: ['regex-tester', 'sort-lines', 'markdown-previewer'],
  }),
  tool('duplicate-line-remover', 'Duplicate line remover', 'text', 'Remove repeated lines from a list, keeping the first copy of each.', {
    keywords: 'dedupe unique repeated list clean filter',
    accept: ['.txt', '.csv', 'text/*'],
    text: true,
    about: [
      'Lines are compared exactly, unless letter case or spaces at the ends are ignored. The first occurrence of each line is kept in its original place, and blank lines can be removed as well.',
      'The count under the options shows how many lines were removed.',
    ],
    related: ['sort-lines', 'csv-studio', 'word-counter'],
  }),
  tool('lorem-ipsum-generator', 'Lorem ipsum generator', 'text', 'Generate placeholder text for designs and layouts.', {
    about: [
      'Paragraphs are built from the words of the classic Lorem ipsum passage in random lengths, so no two texts are the same. Choose how many paragraphs there are and how many sentences each may have.',
      'With the opening sentence on, the first paragraph starts with the well-known "Lorem ipsum dolor sit amet" line. HTML output wraps each paragraph in <p> elements, ready to paste into a page.',
    ],
    keywords: 'placeholder dummy filler text mockup design latin',
    related: ['word-counter', 'case-converter', 'markdown-previewer'],
  }),
  tool('diff-checker', 'Diff checker', 'text', 'Compare two texts line by line and see what was added and removed.', {
    keywords: 'compare difference changes diff match two texts versions',
    accept: ['.txt', '.md', 'text/*'],
    text: true,
    about: [
      'Matching lines appear on both sides. Removed lines appear on the left and added lines on the right, with a replaced line next to its new version. The comparison finds the longest common sequence of lines, so a block that moved shows as removed and added.',
      'Texts of a few thousand lines compare instantly. Spaces at the ends of lines can be ignored.',
    ],
    related: ['find-and-replace', 'markdown-previewer', 'json-formatter'],
  }),
  tool('markdown-previewer', 'Markdown previewer', 'text', 'Write Markdown and see the rendered result, then copy the HTML.', {
    keywords: 'md readme gfm html render github flavored preview',
    accept: ['.md', '.markdown', '.txt', 'text/*'],
    text: true,
    about: [
      'Tables, task lists, fenced code blocks and other GitHub-flavored syntax are supported. The preview updates as you type and can be copied or downloaded as an HTML fragment.',
      'Markdown can contain raw HTML. Before anything is shown, scripts, styles, forms and other active content are stripped, and "javascript:" links are removed. Images from other websites are only loaded when you ask for them.',
    ],
    related: ['html-entities', 'diff-checker', 'word-counter'],
  }),

  // Design
  tool('color-converter', 'Color converter', 'design', 'Convert colors between HEX, RGB, HSL and HSV with tints and shades.', {
    keywords: 'hex rgb rgba hsl hsla hsv color picker alpha shades tints css',
    text: true,
    about: [
      'Type any HEX code, RGB, HSL or standard CSS color name, or drag the color picker and opacity slider. Every format updates at once with one-click copy buttons.',
      'Tints and shades are mixed toward white and black from the base color without changing its hue. Click any swatch below to copy its hex value.',
    ],
    related: ['contrast-checker', 'color-palette-generator', 'css-gradient-generator', 'palette-from-image'],
  }),
  tool('contrast-checker', 'Contrast checker', 'design', 'Check color contrast against WCAG AA and AAA accessibility thresholds.', {
    keywords: 'wcag accessibility a11y foreground background luminance ratio text',
    about: [
      'Computes the relative luminance ratio between your text color and background color and checks WCAG 2.1 AA and AAA thresholds for normal text, large text and interface graphics.',
      'Contrast is measured on opaque RGB values without compositing semi-transparent colors. Pick solid colors that approximate what appears on screen.',
    ],
    related: ['color-converter', 'color-palette-generator', 'css-box-shadow-generator'],
  }),
  tool('css-box-shadow-generator', 'CSS box shadow generator', 'design', 'Build multi-layer CSS box shadows visually and copy the rule.', {
    keywords: 'css shadow elevation blur spread inset layer generator preview',
    about: [
      'Adjust offset, blur, spread, color, opacity and inset mode across up to six stacked shadow layers, or start from one of the presets. The preview card updates live as you drag.',
      'Only standard CSS box-shadow syntax is generated, with no browser prefixes needed in current browsers.',
    ],
    related: ['css-gradient-generator', 'color-converter', 'contrast-checker'],
  }),
  tool('css-gradient-generator', 'CSS gradient generator', 'design', 'Create linear, radial and conic CSS gradients with custom color stops.', {
    keywords: 'css gradient linear radial conic background stops angle color',
    about: [
      'Switch between linear, radial and conic gradients, place as many color stops as you need along the gradient line, and reverse or randomize stops in one click.',
      'Outputs a standard CSS background declaration ready to paste into a stylesheet.',
    ],
    related: ['css-box-shadow-generator', 'color-palette-generator', 'color-converter'],
  }),
  tool('color-palette-generator', 'Color palette generator', 'design', 'Generate harmonious five-color palettes and export them as CSS or JSON.', {
    keywords: 'harmony analogous complementary triadic monochromatic shades swatches palette',
    text: true,
    about: [
      'Builds analogous, complementary, triadic, monochromatic and shaded five-color schemes around any base color you choose or randomize.',
      'Click any swatch card to copy its hex code, or copy the full palette as CSS custom properties, JSON or a plain hex list.',
    ],
    related: ['color-converter', 'palette-from-image', 'contrast-checker', 'css-gradient-generator'],
  }),

  // Utilities
  tool('qr-code-generator', 'QR code generator', 'utilities', 'Turn text, links or contact details into a downloadable PNG or SVG QR code.', {
    keywords: 'qr code barcode matrix png svg url wifi generator',
    accept: ['.txt', 'text/*'],
    text: true,
    about: [
      'Encodes UTF-8 text into a QR code at the error correction level you pick. Higher error correction tolerates more damage or obstruction at the cost of a denser grid.',
      'Warning: low contrast between foreground and background colors makes codes hard for cameras to scan. Very long texts beyond the version 40 limit cannot fit in a single QR code.',
    ],
    related: ['url-encoder', 'color-converter', 'contrast-checker'],
  }),
  tool('random-number-generator', 'Random number generator', 'utilities', 'Generate random integers or decimals within a range using cryptographic randomness.', {
    keywords: 'rng dice roll lottery integer decimal unique no duplicates random',
    about: [
      'Generates whole numbers or fixed-decimal values between your minimum and maximum bounds using the browser\'s cryptographic random source with rejection sampling, so every outcome is equally likely.',
      'Turn on "No duplicates" in whole-number mode to draw distinct numbers without repeats, such as for raffles or shuffled picks.',
    ],
    related: ['uuid-generator', 'random-string-generator', 'password-generator'],
  }),
  tool('date-calculator', 'Date calculator', 'utilities', 'Measure the days between two dates or add and subtract calendar intervals.', {
    keywords: 'days between calendar age birthday business weekdays add subtract date',
    about: [
      'Measures exact calendar years, months and days between two dates alongside total days, weeks and weekday vs weekend counts. When adding months to a month-end date, days clamp to the target month\'s length.',
      'Counts weekdays as Monday through Friday; public holidays vary by region and are not excluded.',
    ],
    related: ['duration-calculator', 'timestamp-converter', 'unit-converter'],
  }),
  tool('duration-calculator', 'Duration calculator', 'utilities', 'Measure time between clock times or add and subtract durations.', {
    keywords: 'hours minutes seconds elapsed time sheet shift duration add subtract',
    about: [
      'Calculate the duration between two clock times (including across midnight) or sum and subtract multiple hour-minute-second entries at once.',
      'Results are shown in HH:MM:SS, readable labels, decimal hours, total minutes and total seconds for quick entry into timesheets.',
    ],
    related: ['date-calculator', 'timestamp-converter', 'unit-converter'],
  }),

  // Business
  tool('percentage-calculator', 'Percentage calculator', 'business', 'Solve percentage of a value, percent share, percent change and markups.', {
    keywords: 'percent ratio growth increase decrease change proportion math',
    about: [
      'Four side-by-side calculators handle the most common percentage questions at once: X% of Y, X as a percent of Y, percentage change from one number to another, and raising or lowering a value by a percent.',
      'Divisions by zero are flagged rather than producing invalid numbers. Copy buttons grab formatted results with one click.',
    ],
    related: ['discount-calculator', 'vat-tax-calculator', 'compound-interest-calculator'],
  }),
  tool('discount-calculator', 'Discount calculator', 'business', 'Find the sale price, amount saved and optional tax after a percentage off.', {
    keywords: 'sale price off savings markdown coupon retail tax',
    about: [
      'Enter the list price and discount percentage to see how much you save and the final price. Add an optional sales tax rate to compute tax on the discounted total.',
      'Amounts are rounded to two decimal places for currency display.',
    ],
    related: ['percentage-calculator', 'vat-tax-calculator', 'tip-calculator'],
  }),
  tool('tip-calculator', 'Tip calculator', 'business', 'Calculate gratuity, round the total if desired and split the bill fairly.', {
    keywords: 'gratuity restaurant bill split share per person round up',
    about: [
      'Calculates the tip and per-person split for any party size, with quick preset buttons and an option to round the total up to the next whole number.',
      'When a total cannot divide evenly to the cent, a note shows how many people pay one cent more so the shares add up exactly to the bill.',
    ],
    related: ['percentage-calculator', 'discount-calculator', 'vat-tax-calculator'],
  }),
  tool('loan-calculator', 'Loan calculator', 'business', 'Estimate monthly payments, total interest and a yearly amortization table.', {
    keywords: 'mortgage auto loan apr monthly payment interest amortization csv',
    about: [
      'Computes the fixed monthly payment, total interest and a year-by-year principal and interest schedule for an amortized fixed-rate loan.',
      'Assumes standard monthly compounding with no fees, insurance, taxes or variable rate changes. Export the full yearly schedule as CSV.',
    ],
    related: ['compound-interest-calculator', 'percentage-calculator', 'invoice-generator'],
  }),
  tool('invoice-generator', 'Invoice generator', 'business', 'Create invoices with 3 templates, 140+ currencies, multi-tax, payment QR, signature, saved clients/items, print, and direct PDF export.', {
    keywords: 'invoice generator bill receipt pdf print line items multi tax ppn gst vat discount shipping logo qr upi qris signature saved clients backup csv',
    accept: ['.json', 'application/json'],
    about: [
      'Build itemized invoices with live paper preview across Classic, Modern, and Minimal templates, custom accent colors, logo upload, 140+ currencies, 14 regional number/date formats, status stamps, payment QR codes (Pay link, UPI, QRIS), and drawn or typed signatures.',
      'Supports multi-tax stacking (such as PPN or CGST + SGST), tax-inclusive pricing, per-line units/discounts/taxes, total in words, direct vector PDF download, and browser-saved clients, items, and invoice history with CSV and JSON backup.',
    ],
    related: ['receipt-generator', 'proforma-invoice', 'quote-generator', 'vat-tax-calculator'],
  }),
  tool('vat-tax-calculator', 'VAT & tax calculator', 'business', 'Add sales tax or VAT to a net price, or extract tax from a gross total.', {
    keywords: 'vat gst sales tax net gross inclusive exclusive rate',
    about: [
      'Switch between adding tax onto a pre-tax price and backing tax out of a tax-inclusive total, with quick buttons for common rates.',
      'Amounts are rounded to two decimal places. Check your local rounding rules for formal tax filings.',
    ],
    related: ['percentage-calculator', 'discount-calculator', 'invoice-generator'],
  }),
  tool('compound-interest-calculator', 'Compound interest calculator', 'business', 'Project investment or savings growth with regular contributions over time.', {
    keywords: 'savings investment growth apy compounding deposits csv schedule',
    about: [
      'Calculates ending balance, total contributions and interest earned across daily, monthly, quarterly or yearly compounding with optional recurring deposits.',
      'Assumes a constant annual rate with deposits added at the end of each period and does not model inflation, fees or taxes.',
    ],
    related: ['loan-calculator', 'percentage-calculator', 'vat-tax-calculator'],
  }),

  // Social
  tool('hashtag-generator', 'Hashtag generator', 'social', 'Turn a topic into camelCase or lowercase hashtags ready to copy.', {
    keywords: 'social instagram tiktok youtube tags keywords topics copy',
    text: true,
    about: [
      'Builds individual word tags, a combined topic tag and common variation endings from any phrase you type. Click tags to include or exclude them before copying.',
      'Suggestions follow general patterns rather than live platform trends, since nothing is fetched from social networks.',
    ],
    related: ['social-media-character-counter', 'username-generator', 'slugify'],
  }),
  tool('social-media-character-counter', 'Social character counter', 'social', 'Measure post length against limits for X, Instagram, LinkedIn, Bluesky and more.', {
    keywords: 'character count limit twitter x bluesky threads mastodon instagram linkedin youtube tiktok sms',
    accept: ['.txt', '.md', 'text/*'],
    text: true,
    about: [
      'Counts characters, words, lines, hashtags, mentions and links while tracking how close your draft sits to character limits on ten platforms at once.',
      'Counts reflect plain character length; some platforms count certain links or multi-codepoint emoji slightly differently.',
    ],
    related: ['word-counter', 'hashtag-generator', 'engagement-rate-calculator'],
  }),
  tool('engagement-rate-calculator', 'Engagement rate calculator', 'social', 'Measure engagement rate by followers or by reach and impressions.', {
    keywords: 'likes comments shares saves followers reach impressions social analytics',
    about: [
      'Divides total interactions across one or more posts by your follower count or reach to give an average engagement percentage and a breakdown by interaction type.',
      'Choose "By followers" for account-level comparisons or "By reach / impressions" to evaluate how strongly viewers responded to a specific post.',
    ],
    related: ['social-media-character-counter', 'percentage-calculator', 'hashtag-generator'],
  }),
  tool('username-generator', 'Username generator', 'social', 'Create clean handle ideas from an optional keyword and built-in word lists.', {
    keywords: 'handle nickname gamer tag alias social account generator',
    text: true,
    about: [
      'Combines an optional keyword with built-in adjectives and concrete nouns using your chosen separator, capitalization, number suffix and maximum length.',
      'Because GETtheTOOLS works offline without contacting external services, it cannot check whether a handle is currently taken on a website.',
    ],
    related: ['hashtag-generator', 'random-string-generator', 'password-generator'],
  }),

  // Security
  tool('hash-generator', 'Hash generator', 'security', 'Compute SHA-1, SHA-256, SHA-384 and SHA-512 digests for any text.', {
    keywords: 'sha1 sha256 sha384 sha512 digest checksum compare verify text',
    accept: ['.txt', '.json', '.csv', 'text/*'],
    text: true,
    about: [
      'Hashes UTF-8 text using the browser\'s native WebCrypto engine and lets you check the output against an expected digest.',
      'SHA-1 is included only for verifying legacy data and should not be used for security. MD5 is intentionally omitted because WebCrypto does not provide it.',
    ],
    related: ['file-checksum', 'password-generator', 'password-strength-checker', 'jwt-decoder'],
  }),
  tool('password-strength-checker', 'Password strength checker', 'security', 'Estimate how resistant a password is to guessing, offline in this browser.', {
    keywords: 'strength entropy crack time meter common passwords security check',
    about: [
      'Scans for repeated characters, keyboard sequences, calendar years, common passwords and simple character substitutions to estimate entropy and average guess times.',
      'This is a local rule-of-thumb estimate and cannot check whether a password has appeared in an online data breach.',
    ],
    related: ['password-generator', 'random-string-generator', 'hash-generator'],
  }),
  tool('random-string-generator', 'Random string generator', 'security', 'Generate cryptographic random strings, tokens, hex keys or clear codes.', {
    keywords: 'token secret api key hex alphanumeric custom alphabet random',
    about: [
      'Picks characters uniformly from preset alphabets or your own custom character set using rejection sampling over WebCrypto randomness.',
      'Duplicate characters in a custom set are removed automatically so every listed character carries equal probability.',
    ],
    related: ['password-generator', 'uuid-generator', 'random-number-generator'],
  }),
  tool('keypair-generator', 'Keypair generator', 'security', 'Create ECDSA, Ed25519 or RSA key pairs locally in PEM or JWK format.', {
    keywords: 'rsa ecdsa ed25519 public private pem jwk spki pkcs8 webcrypto',
    about: [
      'Generates cryptographic key pairs inside your browser\'s WebCrypto engine and exports them as standard PEM (SPKI / PKCS#8) blocks or JSON Web Keys.',
      'Keys exist only in memory while the page is open and are discarded on reload. Download or copy them somewhere safe before leaving.',
    ],
    related: ['hash-generator', 'jwt-decoder', 'password-generator'],
  }),

  // Files
  tool('unzip-extractor', 'ZIP extractor', 'files', 'Inspect the contents of a ZIP archive and download individual files.', {
    keywords: 'unzip extract archive inspect browse files download zip',
    accept: ['.zip', 'application/zip', 'application/x-zip-compressed'],
    about: [
      'Reads a ZIP archive into memory, lists every file with its uncompressed size and lets you filter by path or download individual files directly.',
      'Password-encrypted ZIP files and multi-gigabyte archives that exceed browser memory cannot be extracted here.',
    ],
    related: ['zip-maker', 'file-checksum', 'batch-file-renamer'],
  }),
  tool('file-checksum', 'File checksum', 'files', 'Calculate SHA-256, SHA-1, SHA-384 and SHA-512 checksums for local files.', {
    keywords: 'sha256 sha1 sha384 sha512 verify integrity file hash compare',
    accept: ['*/*'],
    about: [
      'Reads each file locally in your browser to compute cryptographic checksums and optionally compares every file against an expected hash.',
      'Large files are buffered in memory, and MD5 is omitted because the browser\'s WebCrypto engine does not provide it.',
    ],
    related: ['hash-generator', 'zip-maker', 'unzip-extractor'],
  }),
  tool('batch-file-renamer', 'Batch file renamer', 'files', 'Rename many files with prefixes, replacements, case changes and numbering.', {
    keywords: 'rename bulk prefix suffix replace regex numbering zip files',
    accept: ['*/*'],
    about: [
      'Previews every new filename side by side and checks for empty or duplicate names before building a ZIP download with the renamed copies.',
      'Because browsers cannot rename files directly inside folders on your disk, the renamed copies are packaged into a ZIP archive.',
    ],
    related: ['zip-maker', 'unzip-extractor', 'find-and-replace'],
  }),

  // Images
  tool('image-resizer', 'Image resizer', 'images', 'Resize one or many images by pixel dimensions or by percentage.', {
    keywords: 'resize scale dimensions width height shrink enlarge batch png jpg webp',
    accept: ['image/*'],
    about: [
      'Resize images to an exact width, height or bounding box, or scale them by a percentage. Leave one dimension empty to keep the original proportions automatically.',
      'Choose "Do not enlarge smaller images" to protect small pictures from upscaling blur. Multiple results download together as a ZIP.',
    ],
    related: ['image-compress', 'image-convert', 'image-cropper', 'photo-editor'],
  }),
  tool('image-cropper', 'Image cropper', 'images', 'Crop an image visually with freeform or fixed aspect ratios.', {
    keywords: 'crop trim aspect ratio square 16:9 4:3 png jpg webp cut',
    accept: ['image/*'],
    about: [
      'Drag the crop frame or enter exact pixel coordinates to trim an image, with quick locks for common ratios such as 1:1, 16:9 and 4:5.',
      'JPEG exports fill transparent areas with white because the JPEG format does not support transparency.',
    ],
    related: ['photo-editor', 'image-resizer', 'image-convert'],
  }),
  tool('image-to-base64', 'Image to Base64', 'images', 'Encode an image as a Data URI, raw Base64, HTML img tag or CSS background.', {
    keywords: 'base64 data uri html img css url encode picture inline',
    accept: ['image/*'],
    about: [
      'Reads any browser-readable image into a Base64-encoded Data URI and formats it ready for HTML, CSS or JSON payloads.',
      'Base64 adds roughly 33% to file size, so inline encoding works best for small icons and logos rather than large photographs.',
    ],
    related: ['base64-encoder', 'image-compress', 'image-convert'],
  }),
  tool('palette-from-image', 'Image palette extractor', 'images', 'Pull the dominant colors out of any picture as hex swatches and CSS variables.', {
    keywords: 'extract colors dominant palette swatches image median cut css json',
    accept: ['image/*'],
    about: [
      'Scales the image down in memory and uses median-cut quantization to find 3 to 12 dominant colors along with each color\'s share of opaque pixels.',
      'Mostly transparent pixels are ignored. Click any swatch card to copy its hex code.',
    ],
    related: ['color-palette-generator', 'color-converter', 'photo-editor'],
  }),

  // PDF
  tool('pdf-page-remover', 'Remove PDF pages', 'pdf', 'Pick pages to delete from a PDF and download the remaining pages.', {
    keywords: 'delete remove drop pages trim pdf',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Displays thumbnails of every page so you can mark the pages to remove. The remaining pages are copied losslessly into a new PDF.',
      'Password-protected PDFs cannot be opened here, and at least one page must remain in the saved file.',
    ],
    related: ['pdf-split', 'pdf-reorder-pages', 'pdf-merge'],
  }),
  tool('pdf-reorder-pages', 'Reorder PDF pages', 'pdf', 'Rearrange or reverse the pages of a PDF by dragging thumbnails.', {
    keywords: 'reorder sort rearrange move reverse pages pdf',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Drag page cards or use the arrow buttons to set a new page sequence, then download a new PDF with all text, links and artwork copied across intact.',
      'Password-protected PDFs cannot be opened here.',
    ],
    related: ['pdf-page-remover', 'pdf-rotate', 'pdf-merge', 'pdf-split'],
  }),
  tool('pdf-rotate', 'Rotate PDF pages', 'pdf', 'Turn individual PDF pages or the whole document by 90 or 180 degrees.', {
    keywords: 'rotate turn orientation landscape portrait 90 180 pdf',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Updates each page\'s rotation metadata directly inside the PDF structure without redrawing text or images, so quality and file size stay intact.',
      'Password-protected PDFs cannot be opened here.',
    ],
    related: ['pdf-reorder-pages', 'pdf-page-remover', 'pdf-watermark'],
  }),
  tool('pdf-to-images', 'PDF to images', 'pdf', 'Render PDF pages as PNG, JPEG or WebP images in your browser.', {
    keywords: 'export render pages png jpg jpeg webp pictures pdf',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Draws every selected page onto a canvas at 72 to 216 dpi and exports each page as PNG, JPEG or WebP. Multiple images download together in one ZIP.',
      'Large documents at high resolution take a few seconds per page because rendering happens locally on your device.',
    ],
    related: ['images-to-pdf', 'pdf-split', 'pdf-compress'],
  }),
  tool('images-to-pdf', 'Images to PDF', 'pdf', 'Combine PNG, JPEG, WebP, GIF or SVG pictures into one PDF file.', {
    keywords: 'combine convert pictures photos png jpg webp into pdf',
    accept: ['image/*'],
    about: [
      'Arrange images in order, choose whether pages match each picture or fit onto A4 or US Letter sheets, and export a single PDF document.',
      'JPEG and PNG files are embedded directly; WebP, GIF and SVG images are converted to PNG in memory before embedding.',
    ],
    related: ['pdf-to-images', 'pdf-merge', 'image-convert'],
  }),
  tool('pdf-watermark', 'Watermark a PDF', 'pdf', 'Stamp custom text across every page of a PDF with live preview.', {
    keywords: 'stamp text watermark confidential draft opacity angle pdf',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Preview your watermark over the first page with adjustable font size, opacity, rotation angle, color and placement (center, top, bottom or tiled).',
      'Standard ASCII text is written as vector PDF text; characters outside that alphabet are rendered onto a high-resolution transparent stamp automatically.',
    ],
    related: ['pdf-rotate', 'pdf-merge', 'pdf-compress'],
  }),

  // Media
  tool('audio-trimmer', 'Audio trimmer', 'media', 'Cut a section out of an audio file with optional fades and save as WAV.', {
    keywords: 'cut clip crop sound mp3 wav fade waveform audio trim',
    accept: ['audio/*', '.mp3', '.wav', '.ogg', '.m4a', '.flac', '.webm'],
    about: [
      'Decodes any audio format your browser understands, shows its waveform for visual selection, lets you preview the cut and exports a 16-bit PCM WAV file.',
      'Output is always uncompressed WAV because browsers do not include an MP3 encoder. Long recordings require enough memory to hold the decoded samples.',
    ],
    related: ['audio-to-wav', 'tone-generator', 'zip-maker'],
  }),
  tool('audio-to-wav', 'Audio to WAV converter', 'media', 'Convert MP3, OGG, M4A, FLAC or WebM audio files into PCM WAV.', {
    keywords: 'convert mp3 ogg m4a flac webm wav sample rate mono audio',
    accept: ['audio/*', '.mp3', '.wav', '.ogg', '.m4a', '.flac', '.webm'],
    about: [
      'Decodes audio files with the browser\'s Web Audio engine, optionally resamples to 22.05, 44.1 or 48 kHz or mixes down to mono, and writes 16-bit PCM WAV files.',
      'Only audio codecs supported by your browser can be decoded, and multiple output files are bundled into one ZIP.',
    ],
    related: ['audio-trimmer', 'tone-generator', 'zip-maker'],
  }),
  tool('tone-generator', 'Tone generator', 'media', 'Play sine, square, triangle or sawtooth tones and download them as WAV.', {
    keywords: 'sound frequency hz sine square triangle sawtooth oscillator wav audio test',
    about: [
      'Synthesizes clean test tones from 20 Hz to 20,000 Hz using Web Audio for live listening and pure sample math for 16-bit PCM WAV downloads.',
      'Keep your speaker or headphone volume low before playing high frequencies or square waves.',
    ],
    related: ['audio-trimmer', 'audio-to-wav', 'unit-converter'],
  }),

  // Batch 5: PDF, Images, Data, Developer, Text, Design, Files, Utilities, Business, Social, Security, Media (31 tools)
  tool('pdf-text-extractor', 'PDF text extractor', 'pdf', 'Extract selectable text from all pages or chosen ranges of a PDF.', {
    keywords: 'pdf text extract copy pages range document converter txt',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Reads embedded text runs from every selected PDF page inside your browser and joins them into plain text you can copy, download, or send to another text tool.',
      'Scanned PDFs that store only page images contain no selectable text runs. This tool reports when a PDF yields empty text rather than pretending OCR ran.',
    ],
    related: ['pdf-split', 'word-counter', 'find-and-replace'],
  }),
  tool('pdf-page-numbers', 'Add page numbers to PDF', 'pdf', 'Stamp formatted page numbers across PDF pages with live first-page preview.', {
    keywords: 'pdf page number stamp footer header count batch',
    accept: ['.pdf', 'application/pdf'],
    about: [
      'Choose position, numbering pattern, starting offset, font size, edge margin, color, and whether to skip the cover page while previewing page 1 locally.',
      'Numbers are drawn directly as PDF vector text in the saved file so existing links, selectable text, and images stay sharp.',
    ],
    related: ['pdf-watermark', 'pdf-rotate', 'pdf-merge'],
  }),
  tool('image-watermark', 'Image watermark', 'images', 'Stamp text or a logo image across one or many pictures locally.', {
    keywords: 'watermark logo copyright stamp photo png jpg webp batch',
    accept: ['image/*'],
    about: [
      'Overlay custom text or a transparent PNG/SVG logo at any corner, center, or tiled grid with adjustable size, opacity, and rotation angle.',
      'Process a single photo or a batch exported as a ZIP archive, or forward the stamped pictures straight into the Image compressor or Photo editor.',
    ],
    related: ['photo-editor', 'image-compress', 'pdf-watermark'],
  }),
  tool('favicon-generator', 'Favicon generator', 'images', 'Turn a logo or picture into favicon.ico and standard PNG icon sizes.', {
    keywords: 'favicon ico icon apple-touch-icon webmanifest logo pwa png',
    accept: ['image/*'],
    about: [
      'Adjust corner rounding, padding, and background fill, inspect the pixel previews from 16px to 180px, and export a multi-size favicon.ico binary or a ZIP with all web icon sizes.',
      'The ZIP bundle includes 16px, 32px, 48px, 180px, 192px, and 512px PNGs alongside a starter site.webmanifest and ready-to-paste HTML link tags.',
    ],
    related: ['image-resizer', 'image-convert', 'qr-code-generator'],
  }),
  tool('exif-viewer-stripper', 'EXIF viewer and stripper', 'images', 'Inspect camera metadata inside JPEG, PNG, and WebP photos and remove it losslessly.', {
    keywords: 'exif gps metadata privacy camera photo jpeg png webp strip remove clean',
    accept: ['.jpg', '.jpeg', '.png', '.webp', 'image/jpeg', 'image/png', 'image/webp'],
    about: [
      'Reads EXIF camera tags, GPS pointers, XMP packets, Photoshop APP13 blocks, and PNG text chunks directly from the binary file header.',
      'Stripping removes those metadata segments without re-encoding pixels, keeping the original image compression intact while shrinking file size.',
    ],
    related: ['file-inspector', 'image-compress', 'photo-editor'],
  }),
  tool('xml-json-converter', 'XML to JSON converter', 'data', 'Convert XML documents to formatted JSON and serialize JSON back to XML.', {
    keywords: 'xml json convert parse attributes cdata format transform',
    accept: ['.xml', '.json', 'application/xml', 'text/xml', 'application/json', 'text/*'],
    text: true,
    about: [
      'Parses elements, attributes, repeated tags, and CDATA sections using a built-in JavaScript parser without relying on remote converters.',
      'Elements with XML attributes store them under an @attributes object so converting JSON back to XML preserves structure cleanly.',
    ],
    related: ['json-formatter', 'yaml-json-converter', 'json-diff'],
  }),
  tool('json-diff', 'JSON structural diff', 'data', 'Compare two JSON documents by key path and array index to spot structural changes.', {
    keywords: 'json diff compare keys objects arrays added removed changed',
    accept: ['.json', 'application/json', 'text/*'],
    text: true,
    about: [
      'Walks both parsed JSON trees key by key rather than line by line, so reordered object properties or different formatting no longer create noisy diffs.',
      'Filter the table to added, removed, or changed paths, format both inputs cleanly, or copy the structured JSON diff list.',
    ],
    related: ['diff-checker', 'json-formatter', 'xml-json-converter'],
  }),
  tool('markdown-table-generator', 'Markdown table generator', 'data', 'Build formatted Markdown tables interactively or import rows from CSV and TSV.', {
    keywords: 'markdown table md grid csv tsv alignment generator readme',
    accept: ['.csv', '.tsv', '.txt', 'text/*'],
    text: true,
    about: [
      'Edit header labels, per-column alignment (left, center, right), and cell contents with a live formatted Markdown table and rendered HTML preview.',
      'Import existing spreadsheet columns via CSV or TSV paste, copy the aligned Markdown syntax, or send the result to the Markdown previewer.',
    ],
    related: ['csv-studio', 'markdown-previewer', 'json-to-csv'],
  }),
  tool('cron-parser', 'Cron expression parser', 'developer', 'Translate 5-field cron schedules into plain English and preview the next 10 run times.', {
    keywords: 'cron crontab schedule expression next run utc parser unix',
    text: true,
    about: [
      'Supports standard 5-field POSIX cron syntax with lists, ranges, step intervals, month/weekday names, @daily/@hourly macros, and POSIX day-of-month or weekday rules.',
      'Switch between local device time and UTC to double-check deployment schedules before writing a crontab or workflow file.',
    ],
    related: ['timestamp-converter', 'world-clock-planner', 'regex-tester'],
  }),
  tool('cidr-subnet-calculator', 'IPv4 CIDR subnet calculator', 'developer', 'Calculate network, broadcast, usable host range, wildcard, and binary mask for IPv4 blocks.', {
    keywords: 'cidr subnet ipv4 netmask network broadcast hosts wildcard binary ip',
    text: true,
    about: [
      'Computes exact subnet boundaries, wildcard masks, RFC 1918 private vs public scope, and usable host counts including /31 point-to-point links and /32 host routes.',
      'Drag the prefix slider from /0 to /32 to see host counts and binary subnet masks update immediately.',
    ],
    related: ['number-base-converter', 'chmod-calculator', 'cron-parser'],
  }),
  tool('chmod-calculator', 'Chmod permission calculator', 'developer', 'Convert Unix file permissions between checkboxes, octal digits, and symbolic notation.', {
    keywords: 'chmod unix permissions octal symbolic rwx suid sgid sticky linux',
    text: true,
    about: [
      'Toggle read, write, and execute bits for owner, group, and others plus setuid, setgid, and sticky special flags in sync with octal and rwxr-xr-x inputs.',
      'Apply common presets such as 755, 644, or 600 and copy the ready-to-run chmod command.',
    ],
    related: ['cidr-subnet-calculator', 'number-base-converter', 'cron-parser'],
  }),
  tool('sql-formatter', 'SQL formatter', 'developer', 'Format SQL queries with clean clause breaks and indentation or minify them to one line.', {
    keywords: 'sql format indent pretty minify query uppercase keywords postgres mysql',
    accept: ['.sql', '.txt', 'text/*'],
    text: true,
    about: [
      'Formats SELECT, JOIN, WHERE, GROUP BY, HAVING, and CTE-style clauses while preserving quoted string literals and SQL comments cleanly.',
      'Switch between readable multi-line formatting with configurable keyword casing and compact single-line minification.',
    ],
    related: ['json-formatter', 'regex-tester', 'xml-json-converter'],
  }),
  tool('morse-code-translator', 'Morse code translator', 'text', 'Translate between text, Morse code, and NATO phonetic words with Web Audio playback.', {
    keywords: 'morse code nato phonetic translate dots dashes audio cw beep',
    text: true,
    about: [
      'Converts letters, digits, and common punctuation to International Morse code or NATO phonetic words, and decodes dot/dash sequences back to text.',
      'Listen to generated Morse code directly through synthesized Web Audio tones with adjustable WPM speed and pitch frequency.',
    ],
    related: ['base64-encoder', 'tone-generator', 'case-converter'],
  }),
  tool('text-extractor', 'Text pattern extractor', 'text', 'Extract emails, web URLs, IPv4 addresses, phone numbers, hashtags, or hex colors from text.', {
    keywords: 'extract email url ip phone hashtag mention hex color regex text',
    accept: ['.txt', '.log', '.csv', '.html', 'text/*'],
    text: true,
    about: [
      'Scans pasted logs, HTML snippets, or notes for common patterns without writing regular expressions by hand.',
      'Deduplicate matches, sort results alphabetically, copy one item per line, or send the list onward to Sort lines or CSV studio.',
    ],
    related: ['regex-tester', 'sort-lines', 'duplicate-line-remover'],
  }),
  tool('text-to-speech', 'Text to speech', 'text', 'Read text aloud locally using your browser voice engine with speed and pitch controls.', {
    keywords: 'text to speech tts voice read aloud speechsynthesis narrator',
    text: true,
    about: [
      'Uses the browser built-in SpeechSynthesis API so your text is spoken on-device using available system voices without sending audio or text to any server.',
      'Available voice choices depend on the voices installed in your operating system and browser; browsers without SpeechSynthesis show an availability notice.',
    ],
    related: ['word-counter', 'morse-code-translator', 'audio-recorder'],
  }),
  tool('css-border-radius-generator', 'CSS border-radius generator', 'design', 'Shape 4-corner or elliptical 8-value CSS border radii visually with instant copyable code.', {
    keywords: 'css border radius rounded corners pill blob elliptical ui generator',
    about: [
      'Adjust horizontal corners uniformly or independently in px or %, or switch on elliptical 8-value mode for organic blob shapes.',
      'Copy the generated CSS border-radius declaration straight into your stylesheet.',
    ],
    related: ['css-box-shadow-generator', 'css-gradient-generator', 'type-scale-calculator'],
  }),
  tool('type-scale-calculator', 'Modular typography scale calculator', 'design', 'Preview modular font size hierarchies in px and rem and copy CSS custom properties.', {
    keywords: 'typography scale ratio rem px font size modular css design system',
    about: [
      'Start from any base pixel size and pick a musical or geometric scale ratio (from 1.125 Major second to 1.618 Golden ratio) to preview headings and body steps live.',
      'Edit the specimen sentence to test wrap behavior and copy generated CSS variables ready for :root.',
    ],
    related: ['css-border-radius-generator', 'contrast-checker', 'color-converter'],
  }),
  tool('file-inspector', 'Binary file signature and hex inspector', 'files', 'Inspect any file magic bytes, MIME signature match, SHA-256 digest, and hex + ASCII header.', {
    keywords: 'hex viewer magic bytes file signature mime extension mismatch sha256 inspector',
    accept: ['*/*'],
    about: [
      'Examines the opening bytes of any local file to identify its real format (PDF, PNG, JPEG, ZIP, WebM, MP4, SQLite, Wasm, or plain UTF-8 text) even if the filename extension was changed.',
      'Computes the full SHA-256 digest and renders a formatted hex and ASCII dump of the first bytes in memory.',
    ],
    related: ['file-checksum', 'exif-viewer-stripper', 'unzip-extractor'],
  }),
  tool('barcode-generator', 'Barcode generator', 'utilities', 'Create crisp Code 128B and EAN-13 retail barcodes locally and export PNG or SVG.', {
    keywords: 'barcode code128 ean13 upc retail label generator png svg',
    text: true,
    about: [
      'Encodes alphanumeric text using Code 128B (with automatic checksum bars) or 12/13-digit EAN-13 product numbers (computing or validating the check digit automatically).',
      'Download sharp edge-aligned SVG vectors or PNG images for labels and packaging.',
    ],
    related: ['qr-code-generator', 'contrast-checker', 'favicon-generator'],
  }),
  tool('pomodoro-timer', 'Pomodoro focus timer', 'utilities', 'Run configurable focus and break intervals with a gentle synthesized chime.', {
    keywords: 'pomodoro timer focus countdown interval productivity bell break',
    about: [
      'Tracks focus sprints, short breaks, and long breaks in the browser tab title so you can see remaining time while working in another window.',
      'When an interval completes, an optional two-note chime plays locally via Web Audio API without external audio downloads.',
    ],
    related: ['duration-calculator', 'world-clock-planner', 'date-calculator'],
  }),
  tool('world-clock-planner', 'World clock meeting planner', 'utilities', 'Compare local times across global cities and highlight overlapping 09:00 to 17:00 working hours.', {
    keywords: 'timezone world clock meeting planner utc offset cities overlap',
    about: [
      'Pick any date and drag the 30-minute time slider to see how daylight-saving offsets line up across cities before scheduling a call.',
      'Highlights which cities fall within standard 09:00 to 17:00 business hours and copies a clean timezone summary to your clipboard.',
    ],
    related: ['timestamp-converter', 'date-calculator', 'pomodoro-timer'],
  }),
  tool('profit-margin-calculator', 'Profit margin and markup calculator', 'business', 'Calculate profit margin, markup percentage, fee impact, and suggested selling prices.', {
    keywords: 'margin markup profit pricing cost revenue fees e-commerce business',
    about: [
      'Solve for profit and margin from cost and selling price, or compute the exact selling price needed to hit a target gross margin or markup after platform fees.',
      'Includes a multi-tier margin reference ladder showing price and net profit at 10% through 50% margin.',
    ],
    related: ['percentage-calculator', 'discount-calculator', 'vat-tax-calculator'],
  }),
  tool('salary-hourly-converter', 'Salary and hourly pay converter', 'business', 'Convert pay rates across hourly, daily, weekly, bi-weekly, monthly, and annual gross and net.', {
    keywords: 'salary hourly wage pay rate annual monthly biweekly net tax converter',
    about: [
      'Adjust work hours per week, days per week, paid weeks per year, and an estimated deduction percentage to translate any pay frequency across all others.',
      'Useful when comparing hourly freelance contracts against full-time annual offers.',
    ],
    related: ['profit-margin-calculator', 'percentage-calculator', 'invoice-generator'],
  }),
  tool('utm-link-builder', 'UTM campaign link builder', 'social', 'Build clean UTM tracking URLs without breaking existing query parameters or hashes.', {
    keywords: 'utm campaign source medium link builder url marketing analytics csv',
    text: true,
    about: [
      'Preserves existing URL query string parameters and anchors while adding standard utm_source, utm_medium, utm_campaign, utm_term, and utm_content fields.',
      'Inspect the final query parameter table, apply channel presets, and build a downloadable CSV list of tagged campaign links.',
    ],
    related: ['url-encoder', 'qr-code-generator', 'social-link-previewer'],
  }),
  tool('social-link-previewer', 'Social share card and OG tag previewer', 'social', 'Preview search, large share card, and compact link previews locally and generate Open Graph tags.', {
    keywords: 'open graph og twitter meta tags link preview card seo title description',
    text: true,
    about: [
      'Check how headlines and descriptions fit recommended character lengths across search snippets and social link cards before publishing a page.',
      'Optionally drop a local image file to preview the card layout without making any external network requests, then copy the generated HTML meta tags.',
    ],
    related: ['utm-link-builder', 'social-media-character-counter', 'slugify'],
  }),
  tool('text-encryptor', 'AES-GCM passphrase text encryptor', 'security', 'Encrypt and decrypt short messages or notes locally with a passphrase using AES-256-GCM.', {
    keywords: 'encrypt decrypt aes gcm pbkdf2 passphrase cipher secret local note',
    text: true,
    about: [
      'Derives a 256-bit key from your passphrase using 210,000 PBKDF2-SHA256 iterations with a fresh random 16-byte salt and 12-byte IV on every encryption.',
      'Outputs a portable AT1: payload. If you forget the passphrase, the encrypted text cannot be recovered anywhere.',
    ],
    related: ['hmac-generator', 'password-generator', 'base64-encoder'],
  }),
  tool('hmac-generator', 'HMAC signature generator and verifier', 'security', 'Sign messages with HMAC-SHA256, SHA-384, or SHA-512 keys and verify expected digests.', {
    keywords: 'hmac sha256 sha384 sha512 webhook signature secret key verify hex base64',
    text: true,
    about: [
      'Computes authenticated message digests locally via the Web Crypto API in both lowercase Hex and Base64 formats.',
      'Paste an expected webhook or API signature to check immediately whether the message and shared key match.',
    ],
    related: ['hash-generator', 'text-encryptor', 'jwt-decoder'],
  }),
  tool('totp-authenticator', 'Local TOTP 2FA code generator', 'security', 'Generate live 6- or 8-digit TOTP authenticator codes from a Base32 secret or otpauth:// URI.', {
    keywords: 'totp 2fa authenticator otpauth code secret timer base32',
    text: true,
    about: [
      'Implements standard RFC 6238 time-based one-time passwords with configurable 30s or 60s steps and SHA-1, SHA-256, or SHA-512 algorithms inside your browser.',
      'Useful for testing 2FA QR flows during development or verifying backup secrets offline; nothing is stored or transmitted.',
    ],
    related: ['qr-code-generator', 'hmac-generator', 'password-generator'],
  }),
  tool('video-frame-extractor', 'Video frame extractor', 'media', 'Seek through local video files and export individual frames or timed stills as PNG, JPEG, or WebP.', {
    keywords: 'video frame capture screenshot png jpg webp extract thumbnail mp4 webm',
    accept: ['video/*', '.mp4', '.webm', '.mov', '.mkv', '.ogg'],
    about: [
      'Loads your video file directly into the browser video player so you can scrub frame by frame, capture the current view, or sample evenly spaced stills automatically.',
      'Download individual screenshots or bundle all captured frames into a single ZIP file; video format support follows your browser built-in codecs.',
    ],
    related: ['image-compress', 'image-convert', 'screen-recorder'],
  }),
  tool('audio-recorder', 'Browser audio recorder', 'media', 'Record voice notes or sound from your microphone locally and save as WebM or 16-bit WAV.', {
    keywords: 'microphone voice record audio waveform wav webm recorder',
    about: [
      'Requests microphone permission inside your browser, draws a live input level waveform while recording, and lets you play back immediately without uploading audio.',
      'Save the compressed browser recording directly or decode and export it as uncompressed 16-bit PCM WAV.',
    ],
    related: ['audio-trimmer', 'audio-to-wav', 'screen-recorder'],
  }),
  tool('screen-recorder', 'Local screen and tab recorder', 'media', 'Capture a browser tab, application window, or screen locally as WebM video.', {
    keywords: 'screen recorder capture tab window video mic webm',
    about: [
      'Uses your browser screen-sharing API with optional microphone mixing so clips are recorded locally in memory with pause and resume controls.',
      'Browsers and devices without display capture permission support show a clear availability message; nothing leaves your machine.',
    ],
    related: ['video-frame-extractor', 'audio-recorder', 'zip-maker'],
  }),
];

// The original catalog first, then the tools added later from catalog-src/.
export const TOOLS = [...CORE_TOOLS, ...EXTRA_TOOLS];

export const QUICK_ACTIONS = [
  'photo-editor', 'image-compress', 'image-convert',
  'pdf-merge', 'pdf-split', 'pdf-compress',
  'csv-studio', 'json-formatter', 'password-generator',
  'unit-converter', 'zip-maker', 'word-counter',
];

export const MOST_USED = [
  'photo-editor', 'image-compress', 'image-convert', 'pdf-merge',
  'pdf-editor', 'pdf-compress', 'pdf-split', 'pdf-change-password',
  'json-formatter', 'regex-tester', 'diff-checker', 'qr-code-generator',
  'password-generator', 'uuid-generator', 'base64-encoder', 'timestamp-converter',
];

// Pages that exist whether or not a tool does. `path` is relative to the site root.
export const STATIC_PAGES = [
  { path: 'browse/', name: 'Browse' },
  { path: 'recent/', name: 'Recent' },
  { path: 'favorites/', name: 'Favorites' },
  { path: 'settings/', name: 'Settings' },
  { path: 'privacy/', name: 'Privacy' },
];

const bySlug = new Map(TOOLS.map((t) => [t.slug, t]));
export const toolBySlug = (slug) => bySlug.get(slug);
const byCategorySlug = new Map(CATEGORIES.map((c) => [c.slug, c]));
export const categoryBySlug = (slug) => byCategorySlug.get(slug);

export function toolsIn(category) {
  return TOOLS.filter((t) => t.category === category);
}

export function isKnownPath(path) {
  const clean = path.replace(/^\/|\/$/g, '');
  if (!clean) return true;
  if (STATIC_PAGES.some((p) => p.path === `${clean}/`)) return true;
  const match = clean.match(/^tools\/([a-z0-9-]+)$/);
  if (match) return bySlug.has(match[1]);
  return byCategorySlug.has(clean);
}

function score(toolEntry, terms) {
  const name = toolEntry.name.toLowerCase();
  if (!terms.length) return 1;
  const haystack = [
    name,
    toolEntry.description.toLowerCase(),
    toolEntry.keywords,
    byCategorySlug.get(toolEntry.category)?.name.toLowerCase(),
  ].join(' ');
  let total = 0;
  for (const term of terms) {
    if (name === term) total += 10;
    else if (name.startsWith(term)) total += 6;
    else if (name.includes(term)) total += 4;
    else if (haystack.includes(term)) total += 1;
    else return 0;
  }
  return total;
}

/** Tools matching every search term, best first. An empty query returns every tool. */
export function searchTools(query, { category } = {}) {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return TOOLS
    .filter((t) => !category || t.category === category)
    .map((t) => ({ tool: t, rank: score(t, terms) }))
    .filter((item) => item.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.tool.name.localeCompare(b.tool.name))
    .map((item) => item.tool);
}

/** True when a File (or a {name, type} stand-in) matches one entry of an accept list. */
export function matchesAccept(file, accept = []) {
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  return accept.some((rule) => {
    if (rule === '*/*') return true;
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/**
 * Tools that can open at least one of the files. Tools that accept a wider share of the files
 * come first; tools that accept anything are pushed to the end.
 */
export function toolsForFiles(files) {
  return TOOLS
    .map((t) => {
      const hits = t.accept ? files.filter((f) => matchesAccept(f, t.accept)).length : 0;
      return { tool: t, hits, anything: t.accept?.includes('*/*') };
    })
    .filter((item) => item.hits > 0)
    .sort((a, b) => Number(a.anything) - Number(b.anything)
      || b.hits - a.hits
      || a.tool.name.localeCompare(b.tool.name))
    .map((item) => ({ ...item, files: files.filter((f) => matchesAccept(f, item.tool.accept)) }));
}
