import {
  CategoryUnitProfile,
  MainShopCategory,
  ProductVariant,
  ShopCategory,
} from '../types/domain';
import { CATEGORY_IMAGES } from './categories';

export interface SubCategoryNode {
  name: string;
  emoji: string;
  thumbTint: string;
  image: string;
  childCategories: string[];
}

export type CategoryGroupName =
  | 'Grocery & Kitchen'
  | 'Snacks & Drinks'
  | 'Fashion & Wellness'
  | 'Home & Pharmacy';

export interface MainCategoryConfig {
  id: MainShopCategory;
  shortLabel: string;
  group: CategoryGroupName;
  commissionCategory: ShopCategory;
  unitProfile: CategoryUnitProfile;
  defaultUnits: string[];
  hasColorOption?: boolean;
  hasRxToggle?: boolean;
  hasEgglessVegToggle?: boolean;
  requiresFssai?: boolean;
  requiresDrugLicense?: boolean;
  emoji: string;
  image: string;
  tileBg: string;
  subCategories: SubCategoryNode[];
}

export const CATEGORY_GROUPS: CategoryGroupName[] = [
  'Grocery & Kitchen',
  'Snacks & Drinks',
  'Fashion & Wellness',
  'Home & Pharmacy',
];

export const MAIN_CATEGORIES: MainCategoryConfig[] = [
  {
    id: 'Kirana & Daily Needs',
    shortLabel: 'Kirana & Daily',
    group: 'Grocery & Kitchen',
    commissionCategory: 'Kirana',
    unitProfile: 'kirana',
    defaultUnits: ['gm', 'kg', 'ml', 'L', 'pack', 'piece'],
    emoji: '🌾',
    image: CATEGORY_IMAGES.Kirana,
    tileBg: 'bg-amber-50 border-amber-200/80',
    subCategories: [
      {
        name: 'Atta, Rice & Dal',
        emoji: '🌾',
        thumbTint: 'bg-amber-50',
        image: CATEGORY_IMAGES.Kirana,
        childCategories: ['Atta & Flour', 'Basmati & Rice', 'Dal & Pulses', 'Besan, Sooji & Maida'],
      },
      {
        name: 'Oil, Ghee & Masala',
        emoji: '🫗',
        thumbTint: 'bg-orange-50',
        image: CATEGORY_IMAGES.Kirana,
        childCategories: ['Cooking Oil', 'Desi Ghee', 'Whole Spices', 'Powdered Masala', 'Salt & Sugar'],
      },
      {
        name: 'Dairy, Bread & Eggs',
        emoji: '🥛',
        thumbTint: 'bg-sky-50',
        image: CATEGORY_IMAGES.Kirana,
        childCategories: ['Milk & Curd', 'Butter & Paneer', 'Bread & Pav', 'Eggs'],
      },
      {
        name: 'Breakfast & Instant',
        emoji: '🥣',
        thumbTint: 'bg-yellow-50',
        image: CATEGORY_IMAGES.Kirana,
        childCategories: ['Noodles & Pasta', 'Poha & Oats', 'Cornflakes', 'Sauces & Spreads'],
      },
      {
        name: 'Dry Fruits & Pooja',
        emoji: '🪔',
        thumbTint: 'bg-amber-50',
        image: CATEGORY_IMAGES.Kirana,
        childCategories: ['Almonds & Cashews', 'Dates & Raisins', 'Incense & Pooja Needs'],
      },
    ],
  },
  {
    id: 'Vegetables & Fruits',
    shortLabel: 'Fruits & Veg',
    group: 'Grocery & Kitchen',
    commissionCategory: 'Food',
    unitProfile: 'fresh',
    defaultUnits: ['250g', '500g', '1kg', 'piece', 'box'],
    hasEgglessVegToggle: true,
    requiresFssai: false,
    emoji: '🥦',
    image: CATEGORY_IMAGES.Food,
    tileBg: 'bg-emerald-50 border-emerald-200/80',
    subCategories: [
      {
        name: 'Fresh Vegetables',
        emoji: '🥔',
        thumbTint: 'bg-emerald-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Potato, Onion & Tomato', 'Leafy Greens', 'Seasonal Veg', 'Gourds & Beans'],
      },
      {
        name: 'Fresh Fruits',
        emoji: '🍎',
        thumbTint: 'bg-rose-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Daily Fruits', 'Citrus & Banana', 'Seasonal Fruits', 'Cut Fruits'],
      },
      {
        name: 'Herbs & Exotics',
        emoji: '🌿',
        thumbTint: 'bg-lime-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Coriander & Mint', 'Ginger, Garlic & Chilli', 'Salad & Exotics'],
      },
    ],
  },
  {
    id: 'Snacks & Drinks',
    shortLabel: 'Snacks & Drinks',
    group: 'Snacks & Drinks',
    commissionCategory: 'Kirana',
    unitProfile: 'kirana',
    defaultUnits: ['gm', 'kg', 'ml', 'L', 'pack', 'piece'],
    emoji: '🥤',
    image: CATEGORY_IMAGES.Food,
    tileBg: 'bg-orange-50 border-orange-200/80',
    subCategories: [
      {
        name: 'Chips & Namkeen',
        emoji: '🍟',
        thumbTint: 'bg-orange-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Potato Chips', 'Bhujia & Mixture', 'Popcorn & Makhana', 'Roasted Snacks'],
      },
      {
        name: 'Cold Drinks & Juices',
        emoji: '🥤',
        thumbTint: 'bg-sky-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Soft Drinks', 'Fruit Juices', 'Energy Drinks', 'Water & Soda'],
      },
      {
        name: 'Tea, Coffee & Health',
        emoji: '☕',
        thumbTint: 'bg-amber-50',
        image: CATEGORY_IMAGES.Kirana,
        childCategories: ['Leaf & Green Tea', 'Coffee', 'Health Drinks', 'Sharbat & Mixes'],
      },
      {
        name: 'Biscuits & Chocolates',
        emoji: '🍫',
        thumbTint: 'bg-pink-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Cookies & Biscuits', 'Chocolates', 'Wafers & Candies', 'Rusks'],
      },
    ],
  },
  {
    id: 'Bakery & Sweets',
    shortLabel: 'Bakery & Sweets',
    group: 'Snacks & Drinks',
    commissionCategory: 'Food',
    unitProfile: 'fresh',
    defaultUnits: ['250g', '500g', '1kg', 'piece', 'box'],
    hasEgglessVegToggle: true,
    requiresFssai: true,
    emoji: '🍰',
    image: CATEGORY_IMAGES.Food,
    tileBg: 'bg-pink-50 border-pink-200/80',
    subCategories: [
      {
        name: 'Indian Mithai',
        emoji: '🍬',
        thumbTint: 'bg-amber-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Ladoo & Barfi', 'Rasgulla & Gulab Jamun', 'Kaju Katli', 'Festival Gift Boxes'],
      },
      {
        name: 'Cakes & Pastries',
        emoji: '🎂',
        thumbTint: 'bg-pink-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Birthday Cakes', 'Pastries', 'Jar Cakes', 'Brownies & Muffins'],
      },
      {
        name: 'Bakery & Breads',
        emoji: '🥐',
        thumbTint: 'bg-orange-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Fresh Bread', 'Puffs & Patties', 'Cream Rolls & Rusk', 'Cookies & Buns'],
      },
      {
        name: 'Ice Cream & Desserts',
        emoji: '🍨',
        thumbTint: 'bg-purple-50',
        image: CATEGORY_IMAGES.Food,
        childCategories: ['Tubs & Family Packs', 'Cones & Bars', 'Kulfi & Matka'],
      },
    ],
  },
  {
    id: 'Garments & Handloom',
    shortLabel: 'Garments',
    group: 'Fashion & Wellness',
    commissionCategory: 'Garments',
    unitProfile: 'garments',
    defaultUnits: ['S', 'M', 'L', 'XL', 'XXL'],
    hasColorOption: true,
    emoji: '👕',
    image: CATEGORY_IMAGES.Garments,
    tileBg: 'bg-indigo-50 border-indigo-200/80',
    subCategories: [
      {
        name: 'Men Wear',
        emoji: '👔',
        thumbTint: 'bg-indigo-50',
        image: CATEGORY_IMAGES.Garments,
        childCategories: ['T-Shirts', 'Shirts', 'Kurta Pyjama', 'Jeans & Trousers', 'Innerwear'],
      },
      {
        name: 'Women Wear',
        emoji: '👗',
        thumbTint: 'bg-rose-50',
        image: CATEGORY_IMAGES.Garments,
        childCategories: ['Kurtis & Suits', 'Sarees & Dupatta', 'Tops & Leggings', 'Nightwear'],
      },
      {
        name: 'Kids Wear',
        emoji: '🧒',
        thumbTint: 'bg-sky-50',
        image: CATEGORY_IMAGES.Garments,
        childCategories: ['Boys Sets', 'Girls Dresses', 'Baby Wear', 'School Socks'],
      },
      {
        name: 'Handloom & Bedding',
        emoji: '🛏️',
        thumbTint: 'bg-teal-50',
        image: CATEGORY_IMAGES.Handloom,
        childCategories: ['Bedsheets', 'Towels & Napkins', 'Curtains', 'Blankets & Quilts', 'Cushion Covers'],
      },
    ],
  },
  {
    id: 'Beauty & Personal Care',
    shortLabel: 'Beauty & Care',
    group: 'Fashion & Wellness',
    commissionCategory: 'General Store',
    unitProfile: 'kirana',
    defaultUnits: ['gm', 'kg', 'ml', 'L', 'pack', 'piece'],
    emoji: '🧴',
    image: CATEGORY_IMAGES['General Store'],
    tileBg: 'bg-fuchsia-50 border-fuchsia-200/80',
    subCategories: [
      {
        name: 'Bath & Body',
        emoji: '🧼',
        thumbTint: 'bg-sky-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Soaps & Bodywash', 'Handwash', 'Talc & Deodorant', 'Body Lotion'],
      },
      {
        name: 'Hair Care',
        emoji: '💆',
        thumbTint: 'bg-fuchsia-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Shampoo', 'Conditioner', 'Hair Oil', 'Hair Colour'],
      },
      {
        name: 'Skin & Grooming',
        emoji: '✨',
        thumbTint: 'bg-rose-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Face Wash', 'Creams & Sunscreen', 'Shaving & Razors', 'Oral Care'],
      },
      {
        name: 'Baby & Hygiene',
        emoji: '👶',
        thumbTint: 'bg-pink-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Diapers & Wipes', 'Baby Lotion & Powder', 'Sanitary Pads'],
      },
    ],
  },
  {
    id: 'Medical & Pharmacy',
    shortLabel: 'Medical',
    group: 'Home & Pharmacy',
    commissionCategory: 'Medical',
    unitProfile: 'medical',
    defaultUnits: ['strip', 'bottle', 'box', 'tube'],
    hasRxToggle: true,
    requiresDrugLicense: true,
    emoji: '💊',
    image: CATEGORY_IMAGES.Medical,
    tileBg: 'bg-cyan-50 border-cyan-200/80',
    subCategories: [
      {
        name: 'Fever, Cold & Pain',
        emoji: '💊',
        thumbTint: 'bg-cyan-50',
        image: CATEGORY_IMAGES.Medical,
        childCategories: ['Tablets & Capsules', 'Cough Syrup', 'Pain Balm & Spray', 'Nasal Drops'],
      },
      {
        name: 'Vitamins & Wellness',
        emoji: '🧪',
        thumbTint: 'bg-emerald-50',
        image: CATEGORY_IMAGES.Medical,
        childCategories: ['Multivitamins', 'Protein & ORS', 'Ayurvedic Tonics', 'Digestion & Acidity'],
      },
      {
        name: 'First Aid & Devices',
        emoji: '🩹',
        thumbTint: 'bg-rose-50',
        image: CATEGORY_IMAGES.Medical,
        childCategories: ['Bandages & Antiseptic', 'Thermometers & Strips', 'Masks & Gloves', 'Ointments'],
      },
      {
        name: 'Prescription (Rx)',
        emoji: '📋',
        thumbTint: 'bg-indigo-50',
        image: CATEGORY_IMAGES.Medical,
        childCategories: ['Diabetes Care', 'BP & Heart Care', 'Antibiotics', 'Skin Rx Creams'],
      },
    ],
  },
  {
    id: 'Household Essentials',
    shortLabel: 'Household',
    group: 'Home & Pharmacy',
    commissionCategory: 'General Store',
    unitProfile: 'kirana',
    defaultUnits: ['gm', 'kg', 'ml', 'L', 'pack', 'piece'],
    emoji: '🧹',
    image: CATEGORY_IMAGES['General Store'],
    tileBg: 'bg-slate-100 border-slate-200/90',
    subCategories: [
      {
        name: 'Cleaning & Laundry',
        emoji: '🧺',
        thumbTint: 'bg-sky-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Detergent Powder & Liquid', 'Dishwash Bar & Gel', 'Floor & Toilet Cleaner', 'Scrubs & Mops'],
      },
      {
        name: 'Kitchen & Foil',
        emoji: '🧻',
        thumbTint: 'bg-amber-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Garbage Bags', 'Aluminium Foil & Wrap', 'Tissues & Napkins', 'Utensils & Storage'],
      },
      {
        name: 'Repellents & Fresheners',
        emoji: '🦟',
        thumbTint: 'bg-emerald-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Mosquito Coils & Liquid', 'Air Freshener', 'Naphthalene Balls'],
      },
      {
        name: 'Stationery & Electrical',
        emoji: '💡',
        thumbTint: 'bg-yellow-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Pens & Notebooks', 'Batteries & LED Bulbs', 'Glue & Tape'],
      },
    ],
  },
  {
    id: 'Automobile & Spare Parts',
    shortLabel: 'Auto Parts',
    group: 'Home & Pharmacy',
    commissionCategory: 'General Store',
    unitProfile: 'auto',
    defaultUnits: ['piece', 'set', 'pair', 'bottle', 'ml', 'L', 'pack'],
    emoji: '🔧',
    image: CATEGORY_IMAGES['General Store'],
    tileBg: 'bg-zinc-100 border-zinc-300/80',
    subCategories: [
      {
        name: '2-Wheeler Parts',
        emoji: '🏍️',
        thumbTint: 'bg-sky-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Brake Pads & Shoes', 'Air & Oil Filters', 'Chain & Clutch Cable', 'Mirrors & Levers', 'General Bike Part'],
      },
      {
        name: 'Car Compact Parts',
        emoji: '🚗',
        thumbTint: 'bg-indigo-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Wiper Blades', 'Car Filters & Fuses', 'Compact Brake Pads', 'Car Bulbs & Relays'],
      },
      {
        name: 'Lights, Horn & Electrical',
        emoji: '💡',
        thumbTint: 'bg-amber-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Headlights & Bulbs', 'Indicators & Tail Lights', 'Horn & Electrical', 'Spark Plugs & Fuses'],
      },
      {
        name: 'Oil, Fluids & Accessories',
        emoji: '🛢️',
        thumbTint: 'bg-emerald-50',
        image: CATEGORY_IMAGES['General Store'],
        childCategories: ['Engine Oil & Fluids', 'Chain Lube & Polish', 'Stickers & Accessories', 'Seat & Handle Grips'],
      },
    ],
  },
];

export const SPARE_PART_VEHICLE_TYPES = [
  '2-Wheeler (Bike/Scooter)',
  '4-Wheeler (Car - Compact)',
  'Universal (Bike & Car)',
] as const;

export const SPARE_PART_GROUPS = [
  'Brake Pads',
  'Oil & Air Filters',
  'Headlights & Bulbs',
  'Horn & Electrical',
  'Stickers & Accessories',
  'Engine Oil & Fluids',
  'General Bike Part',
] as const;

export const SPARE_PART_MODEL_SUGGESTIONS = [
  'Splendor',
  'Activa',
  'Pulsar',
  'Shine',
  'Apache',
  'Swift',
  'WagonR',
  'Alto',
  'Universal',
] as const;

export const MAIN_CATEGORY_LIST: MainShopCategory[] = MAIN_CATEGORIES.map((c) => c.id);

export function getMainCategoryConfig(cat?: MainShopCategory | string | null): MainCategoryConfig {
  const found = MAIN_CATEGORIES.find((c) => c.id === cat);
  return found || MAIN_CATEGORIES[0];
}

export function getCommissionCategoryForMain(cat: MainShopCategory): ShopCategory {
  return getMainCategoryConfig(cat).commissionCategory;
}

export function inferMainCategoryFromLegacy(
  legacy?: ShopCategory | null,
  explicit?: MainShopCategory | null
): MainShopCategory {
  if (explicit && MAIN_CATEGORY_LIST.includes(explicit)) return explicit;
  switch (legacy) {
    case 'Medical':
      return 'Medical & Pharmacy';
    case 'Food':
      return 'Bakery & Sweets';
    case 'Garments':
    case 'Handloom':
      return 'Garments & Handloom';
    case 'General Store':
      return 'Household Essentials';
    case 'Kirana':
    default:
      return 'Kirana & Daily Needs';
  }
}

export function getEffectiveShopMainCategory(shop?: {
  category?: ShopCategory;
  shopCategory?: MainShopCategory;
} | null): MainShopCategory {
  return inferMainCategoryFromLegacy(shop?.category, shop?.shopCategory);
}

/**
 * Computes discount percentage from MRP vs Selling Price.
 */
export function getVariantDiscountPct(mrp?: number, price?: number): number {
  const m = Number(mrp) || 0;
  const p = Number(price) || 0;
  if (m <= 0 || p <= 0 || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

/**
 * Computes human-readable per-unit rate, e.g. `₹65.2/kg`, `₹120/L`, `₹18/100g`, `₹15/pc`.
 */
export function calcPerUnitRate(quantity: number, unit: string, price: number): string | null {
  const p = Number(price) || 0;
  if (p <= 0) return null;
  const rawUnit = (unit || '').trim();
  const qty = Number(quantity) || 1;

  // Support compound presets like '250g', '500g', '1kg'
  const compound = rawUnit.match(/^(\d+(?:\.\d+)?)\s*(g|gm|kg|ml|l|L)$/i);
  const effectiveQty = compound ? Number(compound[1]) * qty : qty;
  const u = (compound ? compound[2] : rawUnit).toLowerCase();

  if (effectiveQty <= 0) return null;

  const fmt = (val: number) =>
    val >= 100 || Number.isInteger(val) ? `₹${Math.round(val)}` : `₹${val.toFixed(1).replace(/\.0$/, '')}`;

  if (u === 'gm' || u === 'g') {
    const perKg = (p / effectiveQty) * 1000;
    if (perKg < 10000) return `${fmt(perKg)}/kg`;
    return `${fmt((p / effectiveQty) * 100)}/100g`;
  }
  if (u === 'kg') {
    return `${fmt(p / effectiveQty)}/kg`;
  }
  if (u === 'ml') {
    const perL = (p / effectiveQty) * 1000;
    return `${fmt(perL)}/L`;
  }
  if (u === 'l') {
    return `${fmt(p / effectiveQty)}/L`;
  }
  if (u === 'piece' || u === 'pc' || u === 'strip' || u === 'bottle' || u === 'box' || u === 'tube' || u === 'pack') {
    if (effectiveQty === 1) return `${fmt(p)}/${u === 'piece' ? 'pc' : u}`;
    return `${fmt(p / effectiveQty)}/${u === 'piece' ? 'pc' : u}`;
  }
  return null;
}

/**
 * Returns normalized variants array for any ProductDoc (falls back to single base variant for legacy items).
 */
export function getProductVariants(product: {
  id: string;
  unit: string;
  price: number;
  mrp?: number;
  inStock: boolean;
  color?: string;
  variants?: ProductVariant[];
}): ProductVariant[] {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants.map((v, idx) => ({
      id: v.id || `v-${idx + 1}`,
      quantity: Number(v.quantity) > 0 ? Number(v.quantity) : 1,
      unit: v.unit || product.unit || '1 pc',
      label: v.label || `${v.quantity || 1} ${v.unit || product.unit || 'pc'}`.trim(),
      mrp: Number(v.mrp) > 0 ? Number(v.mrp) : 0,
      price: Number(v.price) > 0 ? Number(v.price) : product.price,
      stock: typeof v.stock === 'number' ? Math.max(0, Math.floor(v.stock)) : v.inStock ? 10 : 0,
      inStock: Boolean(v.inStock) && (typeof v.stock === 'number' ? v.stock > 0 : true),
      color: v.color || undefined,
    }));
  }
  return [
    {
      id: 'default',
      quantity: 1,
      unit: product.unit || '1 pc',
      label: product.unit || '1 pc',
      mrp: Number(product.mrp) > 0 ? Number(product.mrp) : 0,
      price: Number(product.price) || 0,
      stock: product.inStock ? 99 : 0,
      inStock: Boolean(product.inStock),
      color: product.color || undefined,
    },
  ];
}

export function buildCartItemKey(productId: string, variantId?: string): string {
  return `${productId}::${variantId || 'default'}`;
}
