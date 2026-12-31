export type LanguageCode =
  | 'en'
  | 'hi'
  | 'pa'
  | 'hi-Latn'
  | 'bn'
  | 'mr'
  | 'te'
  | 'ta'
  | 'gu'
  | 'kn'
  | 'ml'
  | 'or'
  | 'ur';

export interface LanguageMeta {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  shortLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', shortLabel: 'EN' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', shortLabel: 'हिं' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', dir: 'ltr', shortLabel: 'ਪੰ' },
  { code: 'hi-Latn', nativeName: 'Hinglish', englishName: 'Hinglish', dir: 'ltr', shortLabel: 'HL' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', dir: 'ltr', shortLabel: 'বাং' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', dir: 'ltr', shortLabel: 'मरा' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', dir: 'ltr', shortLabel: 'తె' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', dir: 'ltr', shortLabel: 'த' },
  { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', dir: 'ltr', shortLabel: 'ગુ' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', dir: 'ltr', shortLabel: 'ಕ' },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', dir: 'ltr', shortLabel: 'മ' },
  { code: 'or', nativeName: 'ଓଡ଼ିଆ', englishName: 'Odia', dir: 'ltr', shortLabel: 'ଓ' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', dir: 'rtl', shortLabel: 'اردو' },
];

export interface TranslationDict {
  // Language & Theme
  'lang.title': string;
  'lang.subtitle': string;
  'lang.choose': string;
  'theme.light': string;
  'theme.dark': string;

  // Navigation & Tabs
  'nav.home': string;
  'nav.shops': string;
  'nav.orders': string;
  'nav.cart': string;
  'nav.track': string;
  'nav.profile': string;
  'nav.settings': string;
  'nav.earnings': string;
  'nav.wallet': string;
  'nav.pocket': string;
  'nav.history': string;
  'nav.products': string;
  'nav.menu': string;
  'nav.requests': string;
  'nav.active': string;
  'nav.activeTrip': string;
  'nav.liveOrders': string;
  'nav.handover': string;

  // Common Buttons & States
  'common.add': string;
  'common.added': string;
  'common.continue': string;
  'common.cancel': string;
  'common.save': string;
  'common.accept': string;
  'common.reject': string;
  'common.online': string;
  'common.offline': string;
  'common.retry': string;
  'common.checking': string;
  'common.logout': string;
  'common.signOut': string;
  'common.clear': string;
  'common.apply': string;
  'common.remove': string;
  'common.close': string;
  'common.back': string;
  'common.seeAll': string;
  'common.all': string;
  'common.open': string;
  'common.closed': string;
  'common.featured': string;
  'common.promoted': string;
  'common.outOfStock': string;
  'common.inStock': string;
  'common.loading': string;
  'common.offlineCached': string;
  'common.viewCart': string;

  // Categories
  'cat.all': string;
  'cat.kirana': string;
  'cat.garments': string;
  'cat.handloom': string;
  'cat.medical': string;
  'cat.food': string;
  'cat.general': string;
  'cat.categories': string;

  // Customer Home & Marketplace
  'home.searchPlaceholder': string;
  'home.recommended': string;
  'home.nearbyShops': string;
  'home.allApprovedShops': string;
  'home.shopsSuffix': string;
  'home.deliveryTo': string;
  'home.changeLocation': string;
  'home.rating': string;
  'home.distance': string;
  'home.noShops': string;

  // Service Availability (Shopkeeper + Rider Rule)
  'service.comingSoonTitle': string;
  'service.comingSoonDesc': string;
  'service.needPartner': string;
  'service.needRider': string;
  'service.joinPartner': string;
  'service.joinRider': string;
  'service.waitingShopRider': string;

  // Single-Shop Cart Modal
  'cart.modalTitle': string;
  'cart.modalDesc': string;
  'cart.replaceCart': string;
  'cart.emptyTitle': string;
  'cart.emptyDesc': string;
  'cart.browseShops': string;
  'cart.shopClosedBanner': string;

  // Checkout, Payment & OTP
  'checkout.deliveryDetails': string;
  'checkout.fullName': string;
  'checkout.phoneNumber': string;
  'checkout.deliveryAddress': string;
  'checkout.paymentMethod': string;
  'checkout.exactSplit': string;
  'checkout.upi': string;
  'checkout.scanQr': string;
  'checkout.cod': string;
  'checkout.payOnDrop': string;
  'checkout.applyCoupon': string;
  'checkout.billDetails': string;
  'checkout.itemSubtotal': string;
  'checkout.shopDiscount': string;
  'checkout.deliveryFee': string;
  'checkout.platformFee': string;
  'checkout.handlingFee': string;
  'checkout.rainSurge': string;
  'checkout.totalPayable': string;
  'checkout.totalPaid': string;
  'checkout.placingOrder': string;
  'checkout.placeOrderCod': string;
  'checkout.placeOrderPrepaid': string;
  'checkout.completePrepaidFirst': string;
  'checkout.otpHelper': string;
  'checkout.pickupOtp': string;
  'checkout.deliveryOtp': string;
  'checkout.returnOtp': string;

  // Partner (Shopkeeper)
  'partner.portalLabel': string;
  'partner.shopOpen': string;
  'partner.shopClosed': string;
  'partner.todaySettlement': string;
  'partner.completedOrders': string;
  'partner.grossSales': string;
  'partner.addProduct': string;
  'partner.incomingOrders': string;
  'partner.registrationTitle': string;
  'partner.stateLabel': string;
  'partner.cityLabel': string;

  // Rider
  'rider.portalLabel': string;
  'rider.nearbyRequests': string;
  'rider.acceptTrip': string;
  'rider.verifyPickupOtp': string;
  'rider.verifyDeliveryOtp': string;
  'rider.goOnline': string;
  'rider.goOffline': string;
  'rider.totalEarnings': string;
  'rider.pocketBalance': string;
  'rider.registrationTitle': string;

  // Policies & Support
  'policy.headerTitle': string;
  'policy.about': string;
  'policy.aboutShort': string;
  'policy.contact': string;
  'policy.contactShort': string;
  'policy.privacy': string;
  'policy.privacyShort': string;
  'policy.terms': string;
  'policy.termsShort': string;
  'policy.refund': string;
  'policy.refundShort': string;
  'policy.lastUpdated': string;
  'policy.policiesSupport': string;
  'policy.helpIssue': string;
  'policy.reportIssue': string;
  'policy.submitTicket': string;
}

export type TranslationKey = keyof TranslationDict;
