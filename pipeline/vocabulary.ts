// The shop's canonical values. In a real project these come from Magento itself
// (attribute options, category tree); here they are the Luma demo store's values.

export const COLORS = [
  'Black', 'Blue', 'Brown', 'Gray', 'Green', 'Lavender', 'Orange', 'Purple', 'Red', 'White', 'Yellow',
] as const;

export const SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;

export const CATEGORIES = [
  'Default Category/Men/Tops/Hoodies & Sweatshirts',
  'Default Category/Men/Tops/Jackets',
] as const;

/** Known spellings that are not just a case variant. Deliberately short: the long tail goes to the AI. */
export const ALIASES: Record<'color' | 'size', Record<string, string>> = {
  color: { blk: 'Black', grey: 'Gray' },
  size: { 'x-small': 'XS' },
};

export const VOCAB = { color: COLORS, size: SIZES } as const;

/** Material attribute options (multi-select). */
export const MATERIALS = [
  'Cocona®', 'Cotton', 'Fleece', 'LumaTech™', 'Nylon', 'Polyester', 'Wool',
] as const;

/** German color names for generated storefront copy (DACH store view). */
export const COLORS_DE: Record<(typeof COLORS)[number], string> = {
  Black: 'Schwarz', Blue: 'Blau', Brown: 'Braun', Gray: 'Grau', Green: 'Grün', Lavender: 'Lavendel',
  Orange: 'Orange', Purple: 'Lila', Red: 'Rot', White: 'Weiß', Yellow: 'Gelb',
};
