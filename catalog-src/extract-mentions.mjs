export default {
  slug: 'extract-mentions',
  name: 'Extract mentions',
  category: 'text',
  description: 'Collect @mentions from posts and notes, with a count for each handle.',
  keywords: 'mentions handles at sign social media extract usernames',
  accept: ['text/*'],
  text: true,
  about: [
    'Collects @handles from posts, comments and notes, keeps the @ in the output and counts how often each handle appears. Letters, digits, underscores and periods are accepted inside a handle.',
    'An @ inside an email address is not treated as a mention. A handle with a domain, such as @user@example.social, is cut at the second @ because only the local handle is recognized. The text is capped at 700 characters.',
  ],
  related: ['extract-emails', 'extract-urls', 'text-extractor'],
};
