export default {
  slug: 'bytes-converter',
  name: 'Bytes converter',
  category: 'utilities',
  description: 'Convert between bytes and bits, decimal KB and MB, and binary KiB and MiB.',
  keywords: 'bytes bits kb mb gb kib mib gib data size storage convert',
  about: [
    'One byte is eight bits. The decimal units KB, MB, GB and TB step by 1000; the binary units KiB, MiB, GiB and TiB step by 1024. The table shows both, so a size can be read the way an operating system or a drive maker means it.',
    'Drive makers usually sell capacity in decimal units while some systems report binary ones, which is why a 1 TB drive can show as about 931 GiB. The converter does not inspect a file; it converts the number you type.',
  ],
  related: ['unit-converter', 'area-converter', 'file-inspector'],
};
