export default {
  slug: 'batch-crop',
  name: 'Batch crop to ratio',
  category: 'images',
  description: 'Crop many images to 1:1, 4:5, 16:9 and other ratios from one anchor point.',
  keywords: 'batch crop ratio square 16:9 4:5 images folder zip',
  accept: ['image/*'],
  about: [
    'Each picture is cropped to the largest area of the chosen ratio, measured from the anchor you pick, so nothing is stretched. An optional maximum width shrinks the result after cropping.',
    'The crop never pads or adds bars, so a picture that is already narrower than the ratio is cropped further than expected. The result keeps the source format, and because it is re-encoded, metadata is dropped.',
  ],
  related: ['image-cropper', 'batch-resize', 'batch-rotate'],
};
