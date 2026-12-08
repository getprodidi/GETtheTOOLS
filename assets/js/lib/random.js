// Random values from the browser's cryptographic generator. Usable in the browser and in Node.

/** A uniformly distributed integer from 0 to maxExclusive - 1. Rejection sampling avoids modulo bias. */
export function randomInt(maxExclusive) {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x100000000) {
    throw new RangeError('maxExclusive must be an integer between 1 and 2^32');
  }
  const ceiling = 0x100000000;
  const limit = ceiling - (ceiling % maxExclusive);
  const buffer = new Uint32Array(1);
  let value;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % maxExclusive;
}

export function randomString(alphabet, length) {
  let result = '';
  for (let i = 0; i < length; i += 1) result += alphabet[randomInt(alphabet.length)];
  return result;
}

/** A shuffled copy. */
export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pick(list) {
  return list[randomInt(list.length)];
}

// Common concrete nouns for passphrases: easy to picture, to spell and to type.
const WORD_TEXT = `
apple beach bird black blue bread brick bridge brush bucket button cabin candle castle chair cheese
cherry cloud coffee coin copper corner cotton crayon crown cube cup dance dawn desert dinner doctor
dolphin donkey door dragon dream dress drum duck eagle earth east egg elbow elephant engine feather
fence finger fire fish flag flute forest fork fox frog garden ghost gift ginger glass glove
grape grass green guitar hammer harp hat hawk heart hill honey horse house ice iron island
jacket jar jelly jewel journal juice kangaroo kettle key king kite kitten knee knife lake lamp
lantern ladder leaf lemon letter lighthouse lion lizard lock mango map marble market mask canyon melon
mirror monkey moon morning mountain mouse muffin mushroom nail napkin needle nest night north note ocean
olive onion orange otter oven owl oyster packet paddle paint panda paper parrot pasta peach pearl
pepper piano pillow pine planet plum pocket pond porch potato pumpkin puppet purse quilt rabbit rainbow
river robot rocket roof rope rose sailor salt sand scarf school season seed sheep shell
shirt shoe silver sketch sky snail snow sock soup sparrow spoon spring squirrel star stone strawberry
sugar summer sun sweater swing table teapot temple tent thunder tiger toast tomato tongue tower town
train tree truck trumpet turtle umbrella valley van velvet violin wagon walnut water whale wheat wheel
window winter wolf wonder wood yarn zebra acrobat actor alley almond amber anchor angle ankle antler
apron arch arena arrow artist aspen atlas autumn avalanche badge bagel baker balloon bamboo banana barn
basket bat bay bean beard beetle bell belt bench berry bicycle biscuit bishop bison blanket blossom blouse
boar boat bottle boulder bowl bracelet branch brass breeze broccoli brook broom bubble bugle bulb bundle
burrow butter cabbage cable cactus cake calendar camel camera camp canal canoe cannon card cargo carpet
carriage carton cashew cave celery cellar cement cereal chalk channel chapel charm chart cheetah chess
chest chimney chin chip chocolate chorus church cinema circus clay cliff cloak clock cloth clover coach
coal coast cobweb cocoa coconut comet compass coral cord cork corn costume cottage couch cousin cowboy
cradle crane crate creek crew cricket crocodile croissant crow crust crystal cupboard cupcake curtain
cushion cyclone cymbal daisy dam dart dawn dew diagram diary dinghy dingo dish dock dog doll dome donut
dove drawer driveway drop duckling dune dust dwarf easel echo edge eel eggplant elf elm emerald envelope
eraser faucet falcon farm feast fern ferry field fig fin fir firefly flake flame flannel flint foam fog
fountain frame fridge frost fruit funnel fur gadget gallon garage garland garlic gazelle gecko gem gerbil
giant giraffe glacier globe glow goblet goose gown grain grapefruit grasshopper gravel gravy greenhouse
grove gull gum gutter hail hair hallway ham hammock handle harbor harness harvest hatch hay haze head
heel helmet hen heron hide highway hinge hip hive hollow hood hoof hook horn horseshoe hose hut iceberg
icicle igloo ink inn insect iris ivory jade jaguar jaw jellyfish jersey jet jigsaw jockey journey joy jug
jungle kayak kernel kiln knight knob knot koala lace ladle ladybug lagoon lark latch laundry lava lawn
ledge leek legend lemonade lentil leopard lettuce lid lightning lily limb lime linen lip llama lobby lobster
loft log loom lounge luggage lung lynx machine magnet magazine magpie maize mammal mammoth manor mantle
maple march marina marsh mast mat mattress meadow medal meteor midnight milk mint mitten moat monarch
moose mop mosaic moss moth mound mug mule mustard mutton necklace net newt noodle nose nugget nutmeg oasis
oat octopus oil onyx opal opera orbit orchard orchid organ ox
`;

/** Lowercase words, deduplicated. */
export const WORDS = [...new Set(WORD_TEXT.trim().split(/\s+/))];
