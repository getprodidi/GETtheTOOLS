export default {
  slug: 'app-icon-generator',
  name: 'App icon generator',
  category: 'images',
  description: 'Turn one square image into every iOS and Android launcher icon size, as a ZIP of PNG files.',
  keywords: 'app icon ios android launcher xcode png sizes 512 1024',
  accept: ['image/*'],
  about: [
    'One square image is redrawn at each Apple App Icon size and each Android launcher density, then packed into a ZIP with folders for ios and android. The list of files follows the AppIcon set and the mdpi to xxxhdpi range.',
    'The ZIP holds PNG files only. Adding them to Xcode or an Android project, and building adaptive icon layers, stays a manual step; adaptive icons need separate foreground artwork inside a safe zone.',
  ],
  related: ['favicon-generator', 'image-resizer', 'image-convert'],
};
