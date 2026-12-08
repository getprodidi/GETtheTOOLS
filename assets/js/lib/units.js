// Unit conversions. Pure functions, usable in the browser and in Node.
// Factors are exact where a definition exists ("metre units"), otherwise internationally agreed values.

const u = (id, name, factor) => ({ id, name, factor });

export const UNIT_GROUPS = [
  {
    id: 'length', name: 'Length', defaults: ['km', 'mi'], units: [
      u('mm', 'Millimeters', 0.001), u('cm', 'Centimeters', 0.01), u('m', 'Meters', 1), u('km', 'Kilometers', 1000),
      u('in', 'Inches', 0.0254), u('ft', 'Feet', 0.3048), u('yd', 'Yards', 0.9144), u('mi', 'Miles', 1609.344),
      u('nmi', 'Nautical miles', 1852),
    ],
  },
  {
    id: 'mass', name: 'Weight and mass', defaults: ['kg', 'lb'], units: [
      u('mg', 'Milligrams', 1e-6), u('g', 'Grams', 0.001), u('kg', 'Kilograms', 1), u('t', 'Metric tons', 1000),
      u('oz', 'Ounces', 0.028349523125), u('lb', 'Pounds', 0.45359237), u('st', 'Stones', 6.35029318),
      u('short-ton', 'US tons (short)', 907.18474), u('long-ton', 'UK tons (long)', 1016.0469088),
    ],
  },
  {
    id: 'temperature', name: 'Temperature', defaults: ['c', 'f'], units: [
      { id: 'c', name: 'Celsius', toBase: (v) => v, fromBase: (v) => v },
      { id: 'f', name: 'Fahrenheit', toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (v * 9) / 5 + 32 },
      { id: 'k', name: 'Kelvin', toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
    ],
  },
  {
    id: 'area', name: 'Area', defaults: ['m2', 'ft2'], units: [
      u('mm2', 'Square millimeters', 1e-6), u('cm2', 'Square centimeters', 1e-4), u('m2', 'Square meters', 1),
      u('ha', 'Hectares', 1e4), u('km2', 'Square kilometers', 1e6), u('in2', 'Square inches', 0.00064516),
      u('ft2', 'Square feet', 0.09290304), u('yd2', 'Square yards', 0.83612736), u('acre', 'Acres', 4046.8564224),
      u('mi2', 'Square miles', 2589988.110336),
    ],
  },
  {
    id: 'volume', name: 'Volume', defaults: ['l', 'gal'], units: [
      u('ml', 'Milliliters', 0.001), u('l', 'Liters', 1), u('m3', 'Cubic meters', 1000),
      u('tsp', 'Teaspoons (US)', 0.00492892159375), u('tbsp', 'Tablespoons (US)', 0.01478676478125),
      u('floz', 'Fluid ounces (US)', 0.0295735295625), u('cup', 'Cups (US)', 0.2365882365),
      u('pt', 'Pints (US)', 0.473176473), u('qt', 'Quarts (US)', 0.946352946), u('gal', 'Gallons (US)', 3.785411784),
      u('gal-uk', 'Gallons (UK)', 4.54609), u('in3', 'Cubic inches', 0.016387064), u('ft3', 'Cubic feet', 28.316846592),
    ],
  },
  {
    id: 'speed', name: 'Speed', defaults: ['kmh', 'mph'], units: [
      u('ms', 'Meters per second', 1), u('kmh', 'Kilometers per hour', 1 / 3.6), u('mph', 'Miles per hour', 0.44704),
      u('fts', 'Feet per second', 0.3048), u('knot', 'Knots', 0.5144444444444445),
    ],
  },
  {
    id: 'time', name: 'Time', defaults: ['h', 'min'], units: [
      u('ms', 'Milliseconds', 0.001), u('s', 'Seconds', 1), u('min', 'Minutes', 60), u('h', 'Hours', 3600),
      u('day', 'Days', 86400), u('week', 'Weeks', 604800), u('month', 'Months (average)', 2629746), u('year', 'Years (average)', 31556952),
    ],
  },
  {
    id: 'data', name: 'Data storage', defaults: ['mb', 'mib'], units: [
      u('bit', 'Bits', 0.125), u('b', 'Bytes', 1), u('kb', 'Kilobytes (KB, 1000 B)', 1e3), u('mb', 'Megabytes (MB)', 1e6),
      u('gb', 'Gigabytes (GB)', 1e9), u('tb', 'Terabytes (TB)', 1e12), u('kib', 'Kibibytes (KiB, 1024 B)', 1024),
      u('mib', 'Mebibytes (MiB)', 1048576), u('gib', 'Gibibytes (GiB)', 1073741824), u('tib', 'Tebibytes (TiB)', 1099511627776),
    ],
  },
  {
    id: 'energy', name: 'Energy', defaults: ['kcal', 'kj'], units: [
      u('j', 'Joules', 1), u('kj', 'Kilojoules', 1000), u('mj', 'Megajoules', 1e6), u('cal', 'Calories', 4.184),
      u('kcal', 'Kilocalories', 4184), u('wh', 'Watt-hours', 3600), u('kwh', 'Kilowatt-hours', 3.6e6),
      u('btu', 'British thermal units', 1055.05585262), u('ev', 'Electronvolts', 1.602176634e-19),
    ],
  },
  {
    id: 'power', name: 'Power', defaults: ['hp', 'kw'], units: [
      u('w', 'Watts', 1), u('kw', 'Kilowatts', 1000), u('mw', 'Megawatts', 1e6), u('hp', 'Horsepower (mechanical)', 745.699871582),
      u('btuh', 'BTU per hour', 0.29307107017222), u('ftlbs', 'Foot-pounds per second', 1.3558179483),
    ],
  },
  {
    id: 'pressure', name: 'Pressure', defaults: ['bar', 'psi'], units: [
      u('pa', 'Pascals', 1), u('kpa', 'Kilopascals', 1000), u('mbar', 'Millibars', 100), u('bar', 'Bar', 1e5),
      u('atm', 'Atmospheres', 101325), u('psi', 'Pounds per square inch', 6894.757293168),
      u('mmhg', 'Millimeters of mercury', 133.322387415), u('inhg', 'Inches of mercury', 3386.389),
    ],
  },
  {
    id: 'angle', name: 'Angle', defaults: ['deg', 'rad'], units: [
      u('deg', 'Degrees', 1), u('rad', 'Radians', 57.29577951308232), u('grad', 'Gradians', 0.9),
      u('arcmin', 'Arcminutes', 1 / 60), u('arcsec', 'Arcseconds', 1 / 3600), u('turn', 'Turns', 360),
    ],
  },
];

const groupsById = new Map(UNIT_GROUPS.map((group) => [group.id, group]));

export const groupById = (id) => groupsById.get(id);

export function unitById(groupId, unitId) {
  return groupsById.get(groupId)?.units.find((unit) => unit.id === unitId);
}

/** Converts a value inside one group of units. Returns NaN for unknown ids. */
export function convert(value, groupId, fromId, toId) {
  const from = unitById(groupId, fromId);
  const to = unitById(groupId, toId);
  if (!from || !to) return NaN;
  const base = from.toBase ? from.toBase(value) : value * from.factor;
  return to.fromBase ? to.fromBase(base) : base / to.factor;
}
