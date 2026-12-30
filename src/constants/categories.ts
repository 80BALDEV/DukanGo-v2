import { ShopCategory } from '../types/domain';

export const SHOP_CATEGORIES: ShopCategory[] = [
  'Kirana',
  'Garments',
  'Handloom',
  'General Store',
  'Food',
  'Medical',
];

export const CATEGORY_IMAGES: Record<ShopCategory, string> = {
  Kirana: '/src/assets/images/shop_kirana_1798320067095.jpg',
  Garments: '/src/assets/images/shop_garments_1798320067005.jpg',
  Handloom: '/src/assets/images/shop_handloom_1798320068113.jpg',
  'General Store': '/src/assets/images/shop_general_1798320066774.jpg',
  Food: '/src/assets/images/shop_food_1798320067130.jpg',
  Medical: '/src/assets/images/shop_medical_1798541311028.jpg',
};

export const HERO_DELIVERY_IMAGE = '/src/assets/images/hero_delivery_1798320068732.jpg';

export const REWARI_DEFAULT_COORDS = {
  lat: 28.1972,
  lng: 76.6177,
};
