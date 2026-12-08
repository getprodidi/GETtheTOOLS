export default {
  "slug": "green-screen-remover",
  "name": "Green screen remover",
  "category": "images",
  "description": "Key out green or blue studio backdrops with HSV tolerance and spill suppression.",
  "keywords": "chroma key green screen blue backdrop transparent png despill",
  "accept": [
    "image/*"
  ],
  "about": [
    "Evaluates pixels in HSV color space so green or blue studio backdrops drop cleanly while preserving edge smoothness and natural subject colors.",
    "Click any spot on the preview to sample the backdrop hue and tune spill suppression to neutralize green color cast along hair or clothes."
  ],
  "related": [
    "remove-background",
    "signature-extractor",
    "image-compare"
  ]
};
