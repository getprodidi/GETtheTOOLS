export default {
  slug: 'base32-encoder',
  name: 'Base32 encoder',
  category: 'developer',
  description: 'Encode text to RFC 4648 Base32 or decode Base32 strings with optional case and padding.',
  keywords: 'base32 encode decode rfc4648 totp secret padding uppercase lowercase',
  accept: ['.txt', 'text/*'],
  text: true,
  about: [
    'Encodes UTF-8 text into RFC 4648 Base32 using uppercase or lowercase alphabets with optional = padding, or decodes Base32 strings back into readable text inside your browser.',
    'Decoding ignores whitespace, hyphens, and letter case, which matches how two-factor authentication backup keys are usually formatted; non-UTF-8 byte output falls back to Latin-1 with a clear byte note.',
  ],
  related: ['base64-encoder', 'totp-authenticator', 'ascii-table'],
};
