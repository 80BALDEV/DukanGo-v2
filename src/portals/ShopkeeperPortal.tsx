import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  IdCard,
  KeyRound,
  LifeBuoy,
  LocateFixed,
  LogOut,
  MapPin,
  PackageCheck,
  Pencil,
  Percent,
  Phone,
  Pill,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  Store,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PREP_TIME_OPTIONS } from '../config/pricing';
import { CATEGORY_IMAGES, REWARI_DEFAULT_COORDS } from '../constants/categories';
import {
  calcPerUnitRate,
  getCommissionCategoryForMain,
  getEffectiveShopMainCategory,
  getMainCategoryConfig,
  getProductVariants,
  getVariantDiscountPct,
  MAIN_CATEGORIES,
} from '../constants/catalogTree';
import { DEFAULT_CATEGORY_COMMISSIONS } from '../utils/distanceFee';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../firebase/AuthContext';
import {
  acceptOrderWithPrepTime,
  addProduct,
  getShopKyc,
  recordShopSubscriptionPayment,
  rejectShopOrder,
  removeProduct,
  saveShopPayoutBankDetails,
  submitShopRegistration,
  subscribeApprovedRiders,
  subscribeMyShop,
  subscribeServiceCities,
  subscribeShopOrders,
  subscribeShopProducts,
  toggleProductStock,
  updateProductFull,
  updateProductPrice,
  updateShopOpenToggle,
  updateShopStoreSale,
} from '../firebase/firestoreService';
import { MainShopCategory, ShopCategory } from '../types/domain';
import { OrderDoc, ProductDoc, RiderDoc, ServiceCityDoc, ShopDoc, ShopKycDoc } from '../types/firebase';
import { formatINR, formatTime, sanitizeUrl, sendLocalNotification } from '../utils/format';
import { PhoneOtpLoginCard } from '../components/auth/PhoneOtpLoginCard';
import { CameraPhotoCapture } from '../components/media/CameraPhotoCapture';
import { VariantProductEditor } from '../components/partner/VariantProductEditor';
import { ThemeToggleButton } from '../context/ThemeContext';
import { DukanGoLogo } from '../components/DukanGoLogo';
import { PortalSkeleton } from '../components/PortalSkeleton';
import { OrderCardSkeletonList, ProductListSkeleton } from '../components/Skeleton';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useLanguage } from '../i18n/LanguageContext';
import { LanguageSelector } from '../components/LanguageSelector';
import { DigitalIdCardModal } from '../components/DigitalIdCardModal';
import { HelpChatbotPanel } from '../components/support/HelpChatbotPanel';
import { RefundRequestSection } from '../components/refunds/RefundRequestSection';
import {
  PayoutBankDraft,
  ShopPayoutBankForm,
  validatePayoutBankDraft,
} from '../components/shopkeeper/ShopPayoutBankForm';
import { initiateLockedPayment } from '../services/paymentGateway';
import { getDisplayIdCode } from '../utils/idCode';
import {
  DEFAULT_CITY,
  DEFAULT_STATE,
  INDIAN_STATES,
  inferStateCity,
  normalizeCityName,
  normalizeDistrictName,
  normalizePincode,
  normalizeStateName,
  reverseGeocodeWithRegion,
} from '../utils/location';

type ShopTab = 'incoming' | 'handover' | 'inventory' | 'profile';

const CARD_TYPES = [
  'Udyam / MSME Registration',
  'Shop & Establishment Act',
  'GST Certificate',
  'Aadhaar / Shop Owner ID',
  'PAN Card',
];

export const ShopkeeperPortal: React.FC = () => {
  const { user, authReady, signOutUser } = useAuth();
  const { notify } = useToast();
  const { t } = useLanguage();

  const [shopLoading, setShopLoading] = useState(false);
  const [shop, setShop] = useState<ShopDoc | null>(null);
  const [kyc, setKyc] = useState<ShopKycDoc | null>(null);
  const [hasLoadedShop, setHasLoadedShop] = useState(false);

  // Registration / KYC form state
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [shopName, setShopName] = useState('');
  const [shopNumber, setShopNumber] = useState('');
  const [shopCategory, setShopCategory] = useState<MainShopCategory>('Kirana & Daily Needs');
  const category: ShopCategory = getCommissionCategoryForMain(shopCategory);
  const activeCatConfig = getMainCategoryConfig(shopCategory);
  const [address, setAddress] = useState('');
  const [streetNumber, setStreetNumber] = useState('');
  const [formState, setFormState] = useState(DEFAULT_STATE);
  const [formDistrict, setFormDistrict] = useState('');
  const [formCity, setFormCity] = useState(DEFAULT_CITY);
  const [formPincode, setFormPincode] = useState('');
  const [landmark, setLandmark] = useState('');
  const [lat, setLat] = useState(REWARI_DEFAULT_COORDS.lat);
  const [lng, setLng] = useState(REWARI_DEFAULT_COORDS.lng);
  const [upiId, setUpiId] = useState('');
  const [shopImageUrl, setShopImageUrl] = useState('');
  const [cardType, setCardType] = useState(CARD_TYPES[0]);
  const [cardNumber, setCardNumber] = useState('');
  const [cardImageUrl, setCardImageUrl] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarPhotoUrl, setAadhaarPhotoUrl] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [panPhotoUrl, setPanPhotoUrl] = useState('');
  const [shopLicenseNumber, setShopLicenseNumber] = useState('');
  const [shopLicensePhotoUrl, setShopLicensePhotoUrl] = useState('');
  const [drugLicenseNumber, setDrugLicenseNumber] = useState('');
  const [drugLicensePhotoUrl, setDrugLicensePhotoUrl] = useState('');
  const [fssaiNumber, setFssaiNumber] = useState('');
  const [fssaiPhotoUrl, setFssaiPhotoUrl] = useState('');
  const [payoutBankDraft, setPayoutBankDraft] = useState<PayoutBankDraft>({
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    ifscCode: '',
    upiId: '',
  });
  const [subscriptionAmount, setSubscriptionAmount] = useState('299');
  const [payingSubscription, setPayingSubscription] = useState(false);
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [locating, setLocating] = useState(false);
  const [editingRejected, setEditingRejected] = useState(false);
  const [removedByAdmin, setRemovedByAdmin] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const autoGpsAttemptedRef = React.useRef(false);
  const hadShopRef = React.useRef(false);
  const prevStatusRef = React.useRef<string | null>(null);
  const prevPlacedIdsRef = React.useRef<Set<string>>(new Set());
  const ordersInitRef = React.useRef(false);

  // Operational data
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [products, setProducts] = useState<ProductDoc[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [approvedRiders, setApprovedRiders] = useState<RiderDoc[]>([]);
  const [serviceCities, setServiceCities] = useState<ServiceCityDoc[]>([]);
  const [tab, setTab] = useState<ShopTab>('incoming');
  const [showShopIdCard, setShowShopIdCard] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Prep time selection state
  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null);
  const [selectedPrepTime, setSelectedPrepTime] = useState<number>(15);
  const [busyOrders, setBusyOrders] = useState<Record<string, 'accept' | 'reject'>>({});
  const busyOrdersRef = React.useRef<Set<string>>(new Set());

  // Inventory add/edit state
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDoc | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');
  const [editingMrpValue, setEditingMrpValue] = useState('');

  // Store-wide sale state
  const [storeSalePercentInput, setStoreSalePercentInput] = useState('0');
  const [savingStoreSale, setSavingStoreSale] = useState(false);

  // Live subscription to own shop doc (flips immediately when Admin approves!)
  useEffect(() => {
    if (!authReady || !user) {
      setShop(null);
      setKyc(null);
      setHasLoadedShop(false);
      setRemovedByAdmin(false);
      hadShopRef.current = false;
      prevStatusRef.current = null;
      return;
    }

    setShopLoading(true);
    let active = true;

    const unsub = subscribeMyShop(
      user.uid,
      (nextShop) => {
        if (!active) return;
        if (nextShop) {
          hadShopRef.current = true;
          setRemovedByAdmin(false);
          if (
            prevStatusRef.current &&
            prevStatusRef.current !== nextShop.approvalStatus
          ) {
            if (nextShop.approvalStatus === 'PAUSED') {
              notify('Aapki shop Admin ne Pause kar di hai.', 'error');
            } else if (nextShop.approvalStatus === 'REJECTED') {
              notify('Aapki shop Admin ne Block / Reject kar di hai.', 'error');
            } else if (nextShop.approvalStatus === 'APPROVED') {
              notify('Badhai ho! Aapki shop Admin ne Approve / Active kar di hai!', 'success');
            }
          }
          prevStatusRef.current = nextShop.approvalStatus;
        } else if (hadShopRef.current) {
          // Shop doc existed and was just deleted by Admin in real time!
          setRemovedByAdmin(true);
          prevStatusRef.current = null;
          notify('Admin ne aapki shop remove / delete kar di hai.', 'error');
        }
        setShop(nextShop);
        setHasLoadedShop(true);
        setShopLoading(false);
        if (!nextShop) {
          setOwnerName((v) => v || user.displayName || '');
          setPhone((v) => v || user.phoneNumber || '');
          setEmail((v) => v || user.email || '');
          setProfilePhotoUrl((v) => v || user.photoURL || '');
        }
      },
      () => {
        if (!active) return;
        setHasLoadedShop(true);
        setShopLoading(false);
      }
    );

    getShopKyc(user.uid)
      .then((existingKyc) => {
        if (!active || !existingKyc) return;
        setKyc(existingKyc);
        setOwnerName(existingKyc.ownerName);
        setEmail(existingKyc.email || user.email || '');
        setPhone(existingKyc.phone || user.phoneNumber || '');
        setShopNumber(existingKyc.shopNumber);
        setCardType(existingKyc.cardType);
        setCardNumber(existingKyc.cardNumber);
        setCardImageUrl(existingKyc.cardImageUrl || '');
        setProfilePhotoUrl(existingKyc.profilePhotoUrl || user.photoURL || '');
        setShopImageUrl(existingKyc.bannerPhotoUrl || '');
        setAadhaarNumber(existingKyc.aadhaarNumber || '');
        setAadhaarPhotoUrl(existingKyc.aadhaarPhotoUrl || '');
        setPanNumber(existingKyc.panNumber || '');
        setPanPhotoUrl(existingKyc.panPhotoUrl || '');
        setShopLicenseNumber(existingKyc.shopLicenseNumber || existingKyc.cardNumber || '');
        setShopLicensePhotoUrl(existingKyc.shopLicensePhotoUrl || existingKyc.cardImageUrl || '');
        setDrugLicenseNumber(existingKyc.drugLicenseNumber || '');
        setDrugLicensePhotoUrl(existingKyc.drugLicensePhotoUrl || '');
        setFssaiNumber(existingKyc.fssaiNumber || '');
        setFssaiPhotoUrl(existingKyc.fssaiPhotoUrl || '');
      })
      .catch(() => {
        // Ignore if not yet created
      });

    return () => {
      active = false;
      unsub();
    };
  }, [authReady, user]);

  // Pre-fill rejected shop details when editing to resubmit
  useEffect(() => {
    if (shop && editingRejected) {
      setShopName(shop.name);
      setShopCategory(getEffectiveShopMainCategory(shop));
      setAddress(shop.address);
      const region = inferStateCity({
        state: shop.state,
        city: shop.city,
        address: shop.address,
      });
      setFormState(region.state);
      setFormCity(region.city);
      setLandmark(shop.landmark || '');
      setLat(shop.lat);
      setLng(shop.lng);
      setUpiId(shop.upiId);
      setShopImageUrl(shop.image || '');
    }
  }, [shop, editingRejected]);

  // Keep store-wide sale input synced with Firestore shop doc
  useEffect(() => {
    if (shop) {
      setStoreSalePercentInput(String(shop.storeSalePercent ?? 0));
    }
  }, [shop?.id, shop?.storeSalePercent]);

  const shopId = shop?.id;
  const shopApprovalStatus = shop?.approvalStatus;
  const authUid = user?.uid;

  // Subscribe to shop's orders, inventory, and approved riders once approved
  useEffect(() => {
    if (!authReady || !authUid || !shopId || shopApprovalStatus !== 'APPROVED') {
      ordersInitRef.current = false;
      return;
    }
    ordersInitRef.current = false;
    prevPlacedIdsRef.current = new Set();

    setOrdersLoading(true);
    setProductsLoading(true);
    const u1 = subscribeShopOrders(authUid, (nextOrders) => {
      const prevSet = prevPlacedIdsRef.current;
      const initialized = ordersInitRef.current;
      const nextPlaced = new Set<string>();
      nextOrders.forEach((o) => {
        if (o.status === 'PLACED') {
          nextPlaced.add(o.id);
          if (initialized && !prevSet.has(o.id)) {
            sendLocalNotification(
              `New ${o.paymentMode === 'COD' ? 'COD' : 'Prepaid'} Order ${o.orderNumber}`,
              `${o.customerName} · Payable ₹${o.shopPayableAmount ?? o.subtotal} · Tap to accept & set prep time.`
            );
          }
        }
      });
      prevPlacedIdsRef.current = nextPlaced;
      ordersInitRef.current = true;
      setOrders(nextOrders);
      setOrdersLoading(false);
    });
    const u2 = subscribeShopProducts(authUid, (list) => {
      setProducts(list);
      setProductsLoading(false);
    });
    const u3 = subscribeApprovedRiders(setApprovedRiders);
    const u4 = subscribeServiceCities(setServiceCities);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [authReady, authUid, shopId, shopApprovalStatus]);

  const handleCaptureLocation = () => {
    if (!navigator.geolocation) {
      notify('GPS not supported on this device. Opening map picker.', 'info');
      setMapPickerOpen(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        notify('Shop GPS location captured!', 'success');
        setLocating(false);
        void reverseGeocodeWithRegion(nextLat, nextLng)
          .then((geo) => {
            if (geo.state) setFormState(geo.state);
            if (geo.district) setFormDistrict(geo.district);
            if (geo.city) setFormCity(geo.city);
            if (geo.pincode) setFormPincode(geo.pincode);
            if (geo.streetNumber) setStreetNumber((prev) => prev || geo.streetNumber || '');
            if (geo.address) setAddress((prev) => prev || geo.address);
          })
          .catch(() => {
            // Keep manual state/city values if geocoding fails
          });
      },
      () => {
        notify('Could not auto-detect GPS. Pick your shop location on the map.', 'info');
        setLocating(false);
        setMapPickerOpen(true);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Auto-detect shop GPS once during registration
  useEffect(() => {
    if (shopLoading || shop || autoGpsAttemptedRef.current) return;
    autoGpsAttemptedRef.current = true;
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        setLocating(false);
        notify('Shop location auto-detected!', 'success');
        void reverseGeocodeWithRegion(nextLat, nextLng)
          .then((geo) => {
            if (geo.state) setFormState(geo.state);
            if (geo.district) setFormDistrict(geo.district);
            if (geo.city) setFormCity(geo.city);
            if (geo.pincode) setFormPincode(geo.pincode);
            if (geo.streetNumber) setStreetNumber((prev) => prev || geo.streetNumber || '');
            if (geo.address) setAddress((prev) => prev || geo.address);
          })
          .catch(() => {
            // Silent fallback
          });
      },
      () => {
        setLocating(false);
        notify('Auto-location off. Tap "Select on Map" to set exact location.', 'info');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }, [shopLoading, shop, notify]);

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submittingKyc) return;
    const activePhone = user.phoneNumber || phone;
    if (activePhone.trim().length < 6) {
      notify('Please enter a valid contact number.', 'error');
      return;
    }
    const finalLicenseNum = shopLicenseNumber.trim() || cardNumber.trim();
    if (finalLicenseNum.length < 4) {
      notify('Please enter a valid shop license / registration number.', 'error');
      return;
    }
    if (aadhaarNumber.replace(/\D/g, '').length < 12) {
      notify('Please enter a valid 12-digit Aadhaar number.', 'error');
      return;
    }
    if (panNumber.trim().length < 8) {
      notify('Please enter a valid PAN Card number.', 'error');
      return;
    }
    if (!profilePhotoUrl) {
      notify('Please click your live Owner Selfie photo.', 'error');
      return;
    }
    if (!aadhaarPhotoUrl || !panPhotoUrl || !shopLicensePhotoUrl) {
      notify('Please capture photos of Aadhaar, PAN, and Shop License.', 'error');
      return;
    }
    if (activeCatConfig.requiresDrugLicense && (!drugLicenseNumber.trim() || !drugLicensePhotoUrl)) {
      notify('Medical / Pharmacy shops must provide Drug License number and photo.', 'error');
      return;
    }
    if (activeCatConfig.requiresFssai && (!fssaiNumber.trim() || !fssaiPhotoUrl)) {
      notify('Bakery / Sweets & Food shops must provide FSSAI License number and photo.', 'error');
      return;
    }
    const bankValidationError = validatePayoutBankDraft(payoutBankDraft);
    if (bankValidationError) {
      notify(bankValidationError, 'error');
      return;
    }

    setSubmittingKyc(true);
    try {
      const isResubmit = Boolean(shop && shop.approvalStatus === 'REJECTED');
      await submitShopRegistration(
        user.uid,
        {
          ownerName,
          email: email || user.email || '',
          phone: activePhone,
          profilePhotoUrl,
          shopName,
          shopNumber,
          category,
          shopCategory,
          address,
          streetNumber: streetNumber.trim() || shopNumber.trim(),
          pincode: normalizePincode(formPincode),
          state: normalizeStateName(formState),
          district: normalizeDistrictName(formDistrict),
          city: normalizeCityName(formCity),
          landmark,
          lat,
          lng,
          upiId,
          image: shopImageUrl || activeCatConfig.image || CATEGORY_IMAGES[category],
          bannerPhotoUrl: shopImageUrl || activeCatConfig.image || CATEGORY_IMAGES[category],
          cardType,
          cardNumber: finalLicenseNum,
          cardImageUrl: shopLicensePhotoUrl || cardImageUrl,
          aadhaarNumber,
          aadhaarPhotoUrl,
          panNumber: panNumber.toUpperCase(),
          panPhotoUrl,
          shopLicenseNumber: finalLicenseNum,
          shopLicensePhotoUrl,
          drugLicenseNumber: activeCatConfig.requiresDrugLicense ? drugLicenseNumber : '',
          drugLicensePhotoUrl: activeCatConfig.requiresDrugLicense ? drugLicensePhotoUrl : '',
          fssaiNumber: activeCatConfig.requiresFssai ? fssaiNumber : '',
          fssaiPhotoUrl: activeCatConfig.requiresFssai ? fssaiPhotoUrl : '',
        },
        isResubmit
      );
      await saveShopPayoutBankDetails(user.uid, {
        accountHolderName: payoutBankDraft.accountHolderName,
        bankName: payoutBankDraft.bankName,
        accountNumber: payoutBankDraft.accountNumber,
        ifscCode: payoutBankDraft.ifscCode,
        upiId: payoutBankDraft.upiId || upiId,
      });
      const savedKyc = await getShopKyc(user.uid);
      if (savedKyc) setKyc(savedKyc);
      setEditingRejected(false);
      notify('Shop KYC submitted with photos! Waiting for Admin approval.', 'success');
    } catch {
      notify('Could not submit registration. Please verify all fields.', 'error');
    } finally {
      setSubmittingKyc(false);
    }
  };

  const incomingOrders = useMemo(
    () => orders.filter((o) => o.status === 'PLACED' || o.status === 'ACCEPTED'),
    [orders]
  );

  const handoverOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'RIDER_ASSIGNED' ||
          o.status === 'PICKED_UP' ||
          o.status === 'RETURNING_TO_SHOP' ||
          o.status === 'RETURNED_TO_SHOP' ||
          o.status === 'DELIVERED'
      ),
    [orders]
  );

  const pendingCount = incomingOrders.filter((o) => o.status === 'PLACED').length;
  const returningCount = handoverOrders.filter((o) => o.status === 'RETURNING_TO_SHOP').length;
  const activeOtpCount = handoverOrders.filter(
    (o) => o.status === 'RIDER_ASSIGNED' || o.status === 'RETURNING_TO_SHOP'
  ).length;

  const todaySettlement = useMemo(() => {
    const now = new Date();
    const isSameLocalDay = (d: Date) =>
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    const todaysDelivered = orders.filter((o) => {
      if (o.status !== 'DELIVERED') return false;
      const raw = o.createdAt?.toDate ? o.createdAt.toDate() : null;
      if (raw) return isSameLocalDay(raw);
      const firstTs = o.timeline?.[0]?.timestamp;
      if (!firstTs) return false;
      const parsed = new Date(firstTs);
      return !Number.isNaN(parsed.getTime()) && isSameLocalDay(parsed);
    });

    const grossSales = todaysDelivered.reduce((sum, o) => sum + (o.subtotal || 0), 0);
    const commission = todaysDelivered.reduce(
      (sum, o) => sum + (o.platformCommission ?? 0),
      0
    );
    const netPayable = todaysDelivered.reduce(
      (sum, o) =>
        sum +
        (typeof o.shopPayableAmount === 'number'
          ? o.shopPayableAmount
          : Math.max(0, (o.subtotal || 0) - (o.platformCommission ?? 0))),
      0
    );

    return {
      completedOrders: todaysDelivered.length,
      grossSales,
      commission,
      netPayable,
      dateLabel: now.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
  }, [orders]);

  const handleShareSettlementBill = async () => {
    if (!shop) return;
    const summary = [
      `DukanGo Partner — Today's Settlement`,
      `Shop: ${shop.name}`,
      `Date: ${todaySettlement.dateLabel}`,
      `Completed Orders: ${todaySettlement.completedOrders}`,
      `Gross Sales: ${formatINR(todaySettlement.grossSales)}`,
      `Platform Commission: -${formatINR(todaySettlement.commission)}`,
      `Net Payable: ${formatINR(todaySettlement.netPayable)}`,
      `Payout UPI: ${shop.upiId}`,
    ].join('\n');
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${shop.name} — Settlement (${todaySettlement.dateLabel})`,
          text: summary,
        });
        return;
      }
    } catch {
      // User dismissed share or share unavailable — fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(summary);
      notify('Settlement bill copied to clipboard!', 'success');
    } catch {
      notify('Could not copy settlement bill.', 'error');
    }
  };

  const handleSaveStoreSale = async (nextActive: boolean, rawPct?: string) => {
    if (!shop || savingStoreSale) return;
    if (shop.offersDisabledByAdmin) {
      notify('Offers are disabled by Admin for this shop.', 'error');
      return;
    }
    const pct = Math.max(0, Math.min(95, Math.round(Number(rawPct ?? storeSalePercentInput) || 0)));
    if (nextActive && pct <= 0) {
      notify('Enter a discount percentage (1–95%) to enable Store Sale.', 'error');
      return;
    }
    setSavingStoreSale(true);
    try {
      await updateShopStoreSale(shop.id, nextActive, pct);
      setStoreSalePercentInput(String(pct));
      notify(
        nextActive
          ? pct > 80
            ? `Store sale (${pct}% OFF) saved — warning: >80% offers are reviewed by Admin.`
            : `Store-Wide Sale (${pct}% OFF) is now LIVE!`
          : 'Store-Wide Sale turned off.',
        nextActive && pct > 80 ? 'info' : 'success'
      );
    } catch {
      notify('Could not update Store-Wide Sale.', 'error');
    } finally {
      setSavingStoreSale(false);
    }
  };

  const handleConfirmAccept = async (order: OrderDoc) => {
    if (busyOrdersRef.current.has(order.id)) return;
    busyOrdersRef.current.add(order.id);
    setBusyOrders((prev) => ({ ...prev, [order.id]: 'accept' }));
    try {
      const match = await acceptOrderWithPrepTime(
        order,
        selectedPrepTime,
        approvedRiders,
        serviceCities
      );
      setAcceptingOrderId(null);
      notify(
        match.matchedName
          ? `Order accepted (${selectedPrepTime} min). Nearest rider: ${match.matchedName} (${match.matchedDistanceKm} km).`
          : `Order accepted (${selectedPrepTime} min) & broadcast to riders.`,
        'success'
      );
    } catch {
      notify('Could not accept order. Try again.', 'error');
    } finally {
      busyOrdersRef.current.delete(order.id);
      setBusyOrders((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleReject = async (order: OrderDoc) => {
    if (busyOrdersRef.current.has(order.id)) return;
    busyOrdersRef.current.add(order.id);
    setBusyOrders((prev) => ({ ...prev, [order.id]: 'reject' }));
    try {
      await rejectShopOrder(order);
      notify(`Order ${order.orderNumber} rejected.`, 'info');
    } catch {
      notify('Could not reject order.', 'error');
    } finally {
      busyOrdersRef.current.delete(order.id);
      setBusyOrders((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleSaveProduct = async (
    payload: Parameters<React.ComponentProps<typeof VariantProductEditor>['onSave']>[0]
  ) => {
    if (!user || !shop || savingProduct) return;
    setSavingProduct(true);
    try {
      if (editingProduct) {
        await updateProductFull(editingProduct.id, payload);
      } else {
        await addProduct({
          shopId: shop.id,
          ownerUid: user.uid,
          ...payload,
        });
      }
      const hasExtremeDiscount = payload.variants.some(
        (v) => v.mrp > v.price && getVariantDiscountPct(v.mrp, v.price) > 80
      );
      setShowAddForm(false);
      setEditingProduct(null);
      notify(
        hasExtremeDiscount
          ? 'Item saved — note: >80% discount will be reviewed by Admin.'
          : editingProduct
            ? 'Product & variants updated!'
            : 'Product added to live catalog!',
        hasExtremeDiscount ? 'info' : 'success'
      );
    } catch {
      notify('Could not save product. Please check all fields.', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  if (!authReady || (user && shopLoading && !hasLoadedShop)) {
    return <PortalSkeleton portal="shopkeeper" />;
  }

  if (!user) {
    return <PhoneOtpLoginCard portal="shopkeeper" />;
  }

  // New shopkeeper registration OR resubmitting rejected KYC
  if (!shop || editingRejected) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 dark:bg-[#0d1110] px-3 sm:px-4 py-6 sm:py-8 pt-safe pb-safe pl-safe pr-safe">
        <form
          onSubmit={handleSubmitKyc}
          className="dg-fade-up mx-auto my-auto w-full max-w-2xl rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-[#161b19] backdrop-blur-md p-5 sm:p-8 shadow-xl space-y-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {sanitizeUrl(profilePhotoUrl) ? (
                <img
                  src={sanitizeUrl(profilePhotoUrl)}
                  alt="Owner"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 rounded-2xl object-cover border border-neutral-200 dark:border-white/10 shadow-xs"
                />
              ) : (
                <DukanGoLogo size="md" className="shrink-0" />
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-neutral-950 dark:text-zinc-100 truncate">
                  {editingRejected ? 'Update & Resubmit Shop KYC' : t('partner.registrationTitle')}
                </h1>
                <p className="text-xs text-neutral-600 dark:text-zinc-400 leading-relaxed">
                  Submit shop details and verification card. Once Admin approves, your live partner dashboard unlocks automatically.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <LanguageSelector variant="compact" />
              <ThemeToggleButton />
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="text-xs font-semibold text-neutral-500 dark:text-zinc-400 hover:text-neutral-900 dark:hover:text-zinc-100 shrink-0 cursor-pointer whitespace-nowrap"
              >
                {t('common.signOut')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Owner Full Name *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Verified Owner Phone *</span>
              <input
                type="tel"
                required
                readOnly={Boolean(user.phoneNumber)}
                minLength={6}
                maxLength={24}
                value={user.phoneNumber || phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98120 00000"
                className={`mt-1 min-h-[44px] w-full rounded-xl border px-3.5 font-mono text-sm ${
                  user.phoneNumber
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold'
                    : 'border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none'
                }`}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Email (optional)</span>
              <input
                type="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="shopowner@example.com"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>

            <CameraPhotoCapture
              label="Owner Live Selfie"
              helperText="Required for Admin verification"
              value={profilePhotoUrl}
              onChange={setProfilePhotoUrl}
              facingMode="user"
              required
              maxDimension={420}
              maxChars={48000}
            />
            <CameraPhotoCapture
              label="Shop Banner / Front Photo"
              helperText="Shown to customers on DukanGo"
              value={shopImageUrl}
              onChange={setShopImageUrl}
              facingMode="environment"
              maxDimension={560}
              maxChars={68000}
            />

            <div className="sm:col-span-2 border-t border-neutral-100 dark:border-white/10 pt-3">
              <p className="text-xs font-bold text-neutral-950 dark:text-zinc-100">Shop Details</p>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Shop Name *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Sharma Kirana & Provisions"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Shop Number / Plot No. *</span>
              <input
                type="text"
                required
                maxLength={40}
                value={shopNumber}
                onChange={(e) => setShopNumber(e.target.value)}
                placeholder="e.g. Shop No. 14, Main Market"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Main Shop Category *</span>
              <select
                required
                value={shopCategory}
                onChange={(e) => setShopCategory(e.target.value as MainShopCategory)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3 text-sm font-medium focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              >
                {MAIN_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji} {c.id} ({c.group})
                  </option>
                ))}
              </select>
              {(() => {
                const comm = DEFAULT_CATEGORY_COMMISSIONS[category];
                return (
                  <span className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                    <span>
                      Commission: {comm.pct}% (cap ₹{comm.cap}) · Admin verifies during KYC
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">· Unit profile: {activeCatConfig.unitProfile}</span>
                  </span>
                );
              })()}
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
                Shop Merchant UPI ID (Customer payments go directly here via exact-amount QR) *
              </span>
              <input
                type="text"
                required
                minLength={5}
                maxLength={100}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value.trim())}
                placeholder="yourshop@okaxis / 98xxxxxxxx@ybl"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-neutral-500 dark:text-zinc-400">
                Payout UPI ID reference only. All customer online payments go strictly through DukanGo amount-locked Razorpay Checkout.
              </span>
            </label>
            <div className="sm:col-span-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleCaptureLocation}
                disabled={locating}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-white/5 text-xs font-bold text-neutral-800 dark:text-zinc-200 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <LocateFixed className="h-4 w-4 text-orange-600" />
                <span>{locating ? 'Detecting Location...' : 'Use Current Location'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMapPickerOpen(true)}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/40 text-xs font-bold text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/60 cursor-pointer"
              >
                <MapPin className="h-4 w-4" />
                <span>Select on Map</span>
              </button>
            </div>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">{t('partner.stateLabel')} *</span>
              <select
                required
                value={formState}
                onChange={(e) => setFormState(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3 text-sm font-medium focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">District *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={formDistrict}
                onChange={(e) => setFormDistrict(e.target.value)}
                placeholder="e.g. Rewari, Gurugram, Alwar"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">{t('partner.cityLabel')} *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={formCity}
                onChange={(e) => setFormCity(e.target.value)}
                placeholder="e.g. Rewari, Gurugram, Jaipur"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">6-Digit Pincode *</span>
              <input
                type="text"
                required
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={formPincode}
                onChange={(e) => setFormPincode(normalizePincode(e.target.value))}
                placeholder="e.g. 123401"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Street Number / गली नंबर / Shop No.</span>
              <input
                type="text"
                maxLength={120}
                value={streetNumber}
                onChange={(e) => setStreetNumber(e.target.value)}
                placeholder="e.g. Gali No. 4, Shop 12"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Landmark</span>
              <input
                type="text"
                maxLength={160}
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Near Main Chowk"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
                Shop Full Address ({[formCity, formDistrict, formState, formPincode].filter(Boolean).join(', ') || 'India'}) *
              </span>
              <textarea
                rows={2}
                required
                minLength={3}
                maxLength={260}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={`Market, Road, ${formCity || 'City'}, ${formState || 'State'}`}
                className="mt-1 w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 py-2.5 text-sm focus:border-neutral-950 dark:focus:border-orange-500 focus:outline-none"
              />
              <span className="mt-1 block font-mono text-[10px] text-neutral-500 dark:text-zinc-400 tabular-nums">
                Pinned GPS: {lat.toFixed(5)}, {lng.toFixed(5)}
              </span>
            </label>

            <div className="sm:col-span-2 border-t border-neutral-100 dark:border-white/10 pt-3">
              <p className="text-xs font-bold text-neutral-950 dark:text-zinc-100">
                KYC Documents &amp; Licenses (Private — Admin Review Only)
              </p>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Aadhaar Card Number *</span>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={20}
                value={aadhaarNumber}
                onChange={(e) => setAadhaarNumber(e.target.value)}
                placeholder="1234 5678 9012"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">PAN Card Number *</span>
              <input
                type="text"
                required
                maxLength={16}
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                placeholder="ABCDE1234F"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm uppercase"
              />
            </label>

            <CameraPhotoCapture
              label="Aadhaar Card Photo"
              value={aadhaarPhotoUrl}
              onChange={setAadhaarPhotoUrl}
              required
              maxDimension={520}
              maxChars={54000}
            />
            <CameraPhotoCapture
              label="PAN Card Photo"
              value={panPhotoUrl}
              onChange={setPanPhotoUrl}
              required
              maxDimension={520}
              maxChars={54000}
            />

            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Shop License Type *</span>
              <select
                value={cardType}
                onChange={(e) => setCardType(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3 text-sm"
              >
                {CARD_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Shop License / Reg. No. *</span>
              <input
                type="text"
                required
                minLength={4}
                maxLength={60}
                value={shopLicenseNumber}
                onChange={(e) => {
                  setShopLicenseNumber(e.target.value);
                  setCardNumber(e.target.value);
                }}
                placeholder="e.g. UDYAM-HR-19-0012345"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm"
              />
            </label>

            <div className="sm:col-span-2">
              <CameraPhotoCapture
                label="Shop License / Registration Photo"
                value={shopLicensePhotoUrl}
                onChange={setShopLicensePhotoUrl}
                required
                maxDimension={540}
                maxChars={54000}
              />
            </div>

            {activeCatConfig.requiresDrugLicense && (
              <>
                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                    Drug License Number (Required for Medical / Pharmacy) *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={drugLicenseNumber}
                    onChange={(e) => setDrugLicenseNumber(e.target.value)}
                    placeholder="e.g. HR/RWR/DL-2024-00123"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm"
                  />
                </label>
                <div className="sm:col-span-2">
                  <CameraPhotoCapture
                    label="Drug License Photo"
                    helperText="Mandatory for Medical / Pharmacy stores"
                    value={drugLicensePhotoUrl}
                    onChange={setDrugLicensePhotoUrl}
                    required
                    maxDimension={540}
                    maxChars={54000}
                  />
                </div>
              </>
            )}

            {activeCatConfig.requiresFssai && (
              <>
                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-orange-700 dark:text-orange-400">
                    FSSAI License Number (Required for Bakery / Sweets &amp; Food) *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={fssaiNumber}
                    onChange={(e) => setFssaiNumber(e.target.value)}
                    placeholder="14-digit FSSAI registration number"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-orange-300 dark:border-orange-700 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm"
                  />
                </label>
                <div className="sm:col-span-2">
                  <CameraPhotoCapture
                    label="FSSAI License Photo"
                    helperText="Mandatory for Food / Restaurant stores"
                    value={fssaiPhotoUrl}
                    onChange={setFssaiPhotoUrl}
                    required
                    maxDimension={540}
                    maxChars={54000}
                  />
                </div>
              </>
            )}
          </div>

          <ShopPayoutBankForm
            shopId={user.uid}
            draft={payoutBankDraft}
            onDraftChange={setPayoutBankDraft}
          />

          <div className="flex flex-wrap gap-3">
            {editingRejected && (
              <button
                type="button"
                onClick={() => setEditingRejected(false)}
                className="min-h-[50px] rounded-2xl border border-neutral-300 dark:border-white/15 px-6 text-sm font-bold text-neutral-800 dark:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submittingKyc}
              className="min-h-[50px] flex-1 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-6 text-sm font-bold text-white shadow-md shadow-orange-500/20 hover:brightness-105 active:scale-[0.97] disabled:bg-none disabled:bg-neutral-300 dark:disabled:bg-neutral-700 disabled:shadow-none transition cursor-pointer"
            >
              {submittingKyc ? 'Submitting KYC...' : 'Submit Shop for Admin Approval'}
            </button>
          </div>
        </form>

        <LocationPickerModal
          open={mapPickerOpen}
          initialLat={lat}
          initialLng={lng}
          initialAddress={address}
          title="Pin Exact Shop Location"
          subtitle="Riders will navigate straight to this pin for pickup."
          onConfirm={(loc) => {
            setLat(Number(loc.lat.toFixed(6)));
            setLng(Number(loc.lng.toFixed(6)));
            if (loc.address) setAddress(loc.address);
            if (loc.state) setFormState(loc.state);
            if (loc.district) setFormDistrict(loc.district);
            if (loc.city) setFormCity(loc.city);
            if (loc.pincode) setFormPincode(loc.pincode);
            if (loc.streetNumber) setStreetNumber((prev) => prev || loc.streetNumber || '');
            setMapPickerOpen(false);
            notify('Exact shop location pinned!', 'success');
          }}
          onClose={() => setMapPickerOpen(false)}
        />
      </div>
    );
  }

  // Instant full-screen notice if Admin removed/deleted the shop live
  if (removedByAdmin && !shop) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 dark:bg-[#0d1110] px-4 py-10 pt-safe pb-safe pl-safe pr-safe">
        <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-rose-200 dark:border-rose-800 bg-white/95 dark:bg-[#161b19] backdrop-blur-md p-6 sm:p-7 text-center shadow-xl space-y-4">
          <div className="flex justify-center">
            <DukanGoLogo size="sm" showWordmark wordmarkSuffix="Partner" />
          </div>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400">
            <Trash2 className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-zinc-100">
            Account Removed by Admin
          </h1>
          <p className="text-sm text-neutral-600 dark:text-zinc-400 leading-relaxed">
            Aapki shop ko DukanGo Admin ne remove / delete kar diya hai. Ab aap naye orders receive nahi kar sakte. Zyada jaankari ke liye Admin support se sampark karein.
          </p>
          <div className="grid grid-cols-1 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                hadShopRef.current = false;
                setRemovedByAdmin(false);
              }}
              className="min-h-[46px] w-full rounded-2xl bg-orange-600 text-sm font-bold text-white cursor-pointer"
            >
              Register Again
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[42px] w-full rounded-xl border border-neutral-200 dark:border-white/15 text-xs font-bold text-neutral-700 dark:text-zinc-300 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Waiting / Paused / Rejected status gate (auto-flips live when Admin approves!)
  if (shop.approvalStatus !== 'APPROVED') {
    const isRejected = shop.approvalStatus === 'REJECTED';
    const isPaused = shop.approvalStatus === 'PAUSED';
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 dark:bg-[#0d1110] px-4 py-10 pt-safe pb-safe pl-safe pr-safe">
        <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-neutral-200 dark:border-white/10 bg-white/95 dark:bg-[#161b19] backdrop-blur-md p-6 sm:p-7 text-center shadow-xl space-y-4">
          <div className="flex justify-center">
            <DukanGoLogo size="sm" showWordmark wordmarkSuffix="Partner" />
          </div>
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
              isRejected || isPaused
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400'
                : 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-400'
            }`}
          >
            {isRejected || isPaused ? (
              <AlertTriangle className="h-8 w-8" />
            ) : (
              <Clock className="h-8 w-8" />
            )}
          </div>
          <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-zinc-100">
            {isRejected
              ? 'Shop Blocked / KYC Rejected'
              : isPaused
                ? 'Shop Paused by Admin'
                : 'Verification Pending'}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-zinc-400 leading-relaxed">
            {isRejected
              ? 'Admin ne aapki shop block / reject kar di hai. Kripya apni shop & KYC details update karke resubmit karein ya Admin se sampark karein.'
              : isPaused
                ? 'Admin ne aapki shop ko temporarily pause kar diya hai. Jab tak Admin dobara activate nahi karega, naye orders nahi aayenge.'
                : `${shop.name} has been submitted for KYC verification. This screen will unlock automatically the instant Admin approves your shop.`}
          </p>
          <div className="rounded-2xl bg-neutral-50 dark:bg-[#0f1412] p-4 text-left text-xs text-neutral-800 dark:text-zinc-300 space-y-1.5 border border-neutral-100 dark:border-white/10">
            <p>
              <strong>Shop:</strong> {shop.name} ({shop.category})
            </p>
            {(shop.city || shop.state) && (
              <p>
                <strong>Location:</strong> {[shop.city, shop.state].filter(Boolean).join(', ')}
              </p>
            )}
            <p>
              <strong>Address:</strong> {shop.address}
            </p>
            {kyc && (
              <>
                <p>
                  <strong>Owner:</strong> {kyc.ownerName} · {kyc.phone}
                </p>
                <p>
                  <strong>KYC:</strong> {kyc.cardType} ·{' '}
                  <span className="font-mono">{kyc.cardNumber}</span>
                </p>
              </>
            )}
          </div>
          {isRejected && (
            <button
              type="button"
              onClick={() => setEditingRejected(true)}
              className="min-h-[46px] w-full rounded-2xl bg-orange-600 text-sm font-bold text-white cursor-pointer"
            >
              Update &amp; Resubmit KYC
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="min-h-[42px] w-full rounded-xl border border-neutral-200 dark:border-white/15 text-xs font-bold text-neutral-700 dark:text-zinc-300 hover:bg-neutral-50 dark:hover:bg-white/5 cursor-pointer"
          >
            {t('common.signOut')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-white dark:bg-[#0d1110] text-neutral-950 dark:text-zinc-100">
      {/* Standalone Shopkeeper Header — NO links to Customer/Rider/Admin */}
      <header className="shrink-0 z-30 border-b border-neutral-200/80 dark:border-white/10 dg-header-edge pt-safe pl-safe pr-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <DukanGoLogo size="xs" showWordmark wordmarkSuffix="Partner" />
            <span className="hidden md:inline text-xs font-semibold text-neutral-500 dark:text-zinc-400 truncate">
              · {shop.name}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageSelector variant="compact" />
            <ThemeToggleButton />
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                updateShopOpenToggle(shop.id, !shop.isOpen)
                  .then(() => notify(shop.isOpen ? 'Shop marked closed' : 'Shop is now OPEN', 'info'))
                  .catch(() => notify('Could not update status', 'error'));
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-bold whitespace-nowrap active:scale-[0.97] transition cursor-pointer ${
                shop.isOpen
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-neutral-200 dark:bg-zinc-800 text-neutral-700 dark:text-zinc-300'
              }`}
            >
              {shop.isOpen && (
                <span className="relative flex h-2 w-2">
                  <span className="dg-pulse-ring h-2 w-2 rounded-full bg-emerald-300" />
                </span>
              )}
              <span>{shop.isOpen ? t('common.open') : t('common.closed')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="dg-scroll-body w-full pl-safe pr-safe">
        <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-12">
        {/* Desktop tabs */}
        <div className="mb-6 hidden lg:flex items-center justify-between border-b border-neutral-200 dark:border-white/10 pb-3">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'incoming', label: pendingCount > 0 ? `${t('nav.liveOrders')} (${pendingCount})` : t('nav.liveOrders') },
                {
                  id: 'handover',
                  label: activeOtpCount > 0 ? `${t('nav.handover')} (${activeOtpCount})` : t('nav.handover'),
                },
                { id: 'inventory', label: `${t('nav.products')} (${products.length})` },
                { id: 'profile', label: t('nav.profile') },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'bg-neutral-950 dark:bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-zinc-400 hover:bg-neutral-100 dark:hover:bg-white/10 hover:text-neutral-950 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <UserCheck className="h-4 w-4" /> Approved Partner
          </span>
        </div>

        {/* Return alert banner */}
        {returningCount > 0 && tab !== 'handover' && (
          <button
            type="button"
            onClick={() => setTab('handover')}
            className="mb-5 flex w-full items-center justify-between gap-3 rounded-2xl bg-rose-700 px-4 py-3.5 text-left text-white cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {returningCount} cancelled order{returningCount > 1 ? 's' : ''} returning to shop
                </p>
                <p className="text-xs text-rose-100">Tap to view the 4-digit Return OTP</p>
              </div>
            </div>
            <span className="text-xs font-bold underline shrink-0">View OTP</span>
          </button>
        )}

        {/* KPI row */}
        <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-4 dg-fade-up">
          <div className="min-w-0 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-3 sm:p-4 shadow-xs">
            <p className="text-[11px] sm:text-xs font-medium text-neutral-500 dark:text-zinc-400 truncate">New Alerts</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-extrabold text-orange-700 dark:text-orange-400 tabular-nums">
              {pendingCount}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-3 sm:p-4 shadow-xs">
            <p className="text-[11px] sm:text-xs font-medium text-neutral-500 dark:text-zinc-400 truncate">Active OTPs</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums">
              {activeOtpCount}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-3 sm:p-4 shadow-xs">
            <p className="text-[11px] sm:text-xs font-medium text-neutral-500 dark:text-zinc-400 truncate">In Stock</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {products.filter((p) => p.inStock).length}
            </p>
          </div>
        </div>

        {/* Today's Settlement Card */}
        {(tab === 'incoming' || tab === 'handover') && (
          <section className="mb-6 rounded-3xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/25 p-4 sm:p-5 space-y-3 dg-fade-up">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  {t('partner.todaySettlement')} · {todaySettlement.dateLabel}
                </p>
                <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
                  {shop.name} · Payout UPI: <span className="font-mono font-semibold">{shop.upiId}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => void handleShareSettlementBill()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800 active:scale-[0.97] transition cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share Bill</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#161b19] px-3 text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 active:scale-[0.97] transition cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl bg-white dark:bg-[#161b19] p-3 border border-emerald-100 dark:border-emerald-900/60">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400">{t('partner.completedOrders')}</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums">
                  {todaySettlement.completedOrders}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#161b19] p-3 border border-emerald-100 dark:border-emerald-900/60">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400">{t('partner.grossSales')}</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums">
                  {formatINR(todaySettlement.grossSales)}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#161b19] p-3 border border-emerald-100 dark:border-emerald-900/60">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400">Commission</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                  −{formatINR(todaySettlement.commission)}
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-700 p-3 text-white">
                <p className="text-[11px] font-medium text-emerald-100">Net Payable</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold tabular-nums">
                  {formatINR(todaySettlement.netPayable)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* INCOMING ORDERS */}
        {tab === 'incoming' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-zinc-100">
              {t('partner.incomingOrders')}
            </h1>
            {ordersLoading && orders.length === 0 ? (
              <OrderCardSkeletonList count={4} />
            ) : incomingOrders.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#161b19] py-14 text-center px-4">
                <Store className="mx-auto h-8 w-8 text-neutral-400 dark:text-zinc-500" />
                <p className="mt-3 text-base font-bold text-neutral-900 dark:text-zinc-100">No incoming alerts yet</p>
                <p className="mt-1 text-sm text-neutral-600 dark:text-zinc-400">
                  New prepaid orders placed for {shop.name} will pop up here in real time.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {incomingOrders.map((order) => {
                  const isPickingPrep = acceptingOrderId === order.id;
                  const orderBusy = busyOrders[order.id];
                  const isOrderBusy = Boolean(orderBusy);
                  return (
                    <article
                      key={order.id}
                      className="flex flex-col justify-between rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs font-semibold text-neutral-500 dark:text-zinc-400">
                              {order.orderNumber} · {formatTime(order.createdAt || order.timeline[0]?.timestamp)}
                            </p>
                            <h2 className="mt-1 text-lg font-extrabold text-neutral-950 dark:text-zinc-100">
                              {order.customerName}
                            </h2>
                            <p className="text-xs text-neutral-600 dark:text-zinc-400">{order.deliveryAddress}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-zinc-400">
                              Shop Payable
                            </p>
                            <p className="font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatINR(
                                typeof order.shopPayableAmount === 'number'
                                  ? order.shopPayableAmount
                                  : order.subtotal
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-neutral-500 dark:text-zinc-400 tabular-nums">
                              Items: {formatINR(order.subtotal)}
                              {(order.platformCommission ?? 0) > 0
                                ? ` − ₹${order.platformCommission} comm.`
                                : ''}
                            </p>
                            <span className="mt-1 inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                              <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-700 dark:text-emerald-400" />
                              {order.paymentMode === 'COD' ? 'COD ORDER' : 'PAID ONLINE'}
                            </span>
                          </div>
                        </div>

                        <ul className="mt-4 divide-y divide-neutral-100 dark:divide-white/10 rounded-2xl bg-neutral-50 dark:bg-[#0f1412] px-4 py-1">
                          {order.items.map((item) => (
                            <li
                              key={item.productId}
                              className="flex items-center justify-between gap-3 py-2.5 text-sm"
                            >
                              <span className="text-neutral-900 dark:text-zinc-100">
                                <span className="font-mono font-bold">{item.quantity}×</span>{' '}
                                {item.name}{' '}
                                <span className="text-xs text-neutral-500 dark:text-zinc-400">({item.unit})</span>
                              </span>
                              <span className="font-mono font-medium text-neutral-700 dark:text-zinc-300 tabular-nums">
                                {formatINR(item.price * item.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 flex items-center justify-between text-xs text-neutral-600 dark:text-zinc-400">
                          {order.customerPhone ? (
                            <a
                              href={`tel:${order.customerPhone}`}
                              className="inline-flex items-center gap-1 font-semibold text-neutral-800 dark:text-zinc-200 hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5" /> {order.customerPhone}
                            </a>
                          ) : (
                            <span />
                          )}
                          <span>{order.distanceKm} km drop</span>
                        </div>
                      </div>

                      <div className="mt-5 border-t border-neutral-100 dark:border-white/10 pt-4">
                        {order.status === 'PLACED' ? (
                          isPickingPrep ? (
                            <div className="space-y-3 rounded-2xl bg-neutral-50 dark:bg-[#0f1412] p-4 border border-neutral-200 dark:border-white/10">
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-950 dark:text-zinc-100">
                                  <Clock className="h-4 w-4 text-orange-600" />
                                  Ready / Preparation Time
                                </span>
                                <button
                                  type="button"
                                  disabled={isOrderBusy}
                                  onClick={() => setAcceptingOrderId(null)}
                                  className="text-xs font-semibold text-neutral-500 dark:text-zinc-400 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  Cancel
                                </button>
                              </div>
                              <div className="grid grid-cols-4 gap-2">
                                {PREP_TIME_OPTIONS.map((mins) => (
                                  <button
                                    key={mins}
                                    type="button"
                                    disabled={isOrderBusy}
                                    onClick={() => setSelectedPrepTime(mins)}
                                    className={`min-h-[42px] rounded-xl font-mono text-xs font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                                      selectedPrepTime === mins
                                        ? 'bg-neutral-950 dark:bg-orange-600 text-white'
                                        : 'border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-800 dark:text-zinc-200'
                                    }`}
                                  >
                                    {mins} min
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                disabled={isOrderBusy}
                                onClick={() => void handleConfirmAccept(order)}
                                className="min-h-[46px] w-full rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-sm hover:brightness-105 active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                              >
                                {orderBusy === 'accept'
                                  ? 'Accepting...'
                                  : `Confirm (${selectedPrepTime} min) & Broadcast to Riders`}
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-3">
                              <button
                                type="button"
                                disabled={isOrderBusy}
                                onClick={() => void handleReject(order)}
                                className="min-h-[46px] rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-transparent text-sm font-bold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                              >
                                {orderBusy === 'reject' ? 'Rejecting...' : t('common.reject')}
                              </button>
                              <button
                                type="button"
                                disabled={isOrderBusy}
                                onClick={() => {
                                  setSelectedPrepTime(15);
                                  setAcceptingOrderId(order.id);
                                }}
                                className="min-h-[46px] rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-sm hover:brightness-105 active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                              >
                                {t('common.accept')}
                              </button>
                            </div>
                          )
                        ) : (
                          <div className="rounded-2xl bg-orange-50 dark:bg-orange-950/40 px-4 py-3">
                            <p className="text-xs font-bold text-orange-950 dark:text-orange-200">
                              Ready in {order.prepTimeMinutes || 15} min · Broadcast live to riders
                            </p>
                            <p className="text-xs text-orange-800 dark:text-orange-300">
                              {order.matchedRiderName
                                ? `Nearest rider: ${order.matchedRiderName} (${order.matchedRiderDistanceKm} km away)`
                                : 'Pickup OTP appears here automatically once a rider accepts.'}
                            </p>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* HANDOVER & RETURNS */}
        {tab === 'handover' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-zinc-100">
              Pickup OTP &amp; Returns
            </h1>
            {handoverOrders.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#161b19] py-14 text-center">
                <p className="text-sm font-semibold text-neutral-600 dark:text-zinc-400">
                  No rider-assigned, returning, or handed-over orders yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {handoverOrders.map((order) => {
                  const isReturning = order.status === 'RETURNING_TO_SHOP';
                  const isReturned = order.status === 'RETURNED_TO_SHOP';
                  const isHandedOver = order.pickupVerified;
                  return (
                    <article
                      key={order.id}
                      className={`rounded-3xl border bg-white dark:bg-[#161b19] p-5 space-y-4 ${
                        isReturning ? 'border-rose-400 dark:border-rose-700' : 'border-neutral-200 dark:border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs font-semibold text-neutral-500 dark:text-zinc-400">
                            {order.orderNumber}
                          </p>
                          <h2 className="mt-1 text-lg font-extrabold text-neutral-950 dark:text-zinc-100">
                            {order.customerName}
                          </h2>
                          <p className="text-xs text-neutral-600 dark:text-zinc-400">
                            Rider: <strong className="text-neutral-900 dark:text-zinc-100">{order.riderName || 'Assigned'}</strong>
                            {order.prepTimeMinutes && <span> · Prep {order.prepTimeMinutes} min</span>}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <span
                            className={`block text-xs font-bold ${
                              isReturning
                                ? 'text-rose-700 dark:text-rose-400'
                                : isReturned
                                  ? 'text-neutral-700 dark:text-zinc-300'
                                  : isHandedOver
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-orange-700 dark:text-orange-400'
                            }`}
                          >
                            {order.status === 'DELIVERED'
                              ? 'Delivered'
                              : isReturning
                                ? 'Returning to Shop'
                                : isReturned
                                  ? 'Returned to Shop'
                                  : isHandedOver
                                    ? 'Ready / Handed Over'
                                    : 'Awaiting Pickup OTP'}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                            PAID ONLINE (Prepaid)
                          </span>
                        </div>
                      </div>

                      {isReturning && order.returnOtp && (
                        <div className="rounded-2xl bg-rose-700 p-4 text-white">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-1.5 text-rose-100">
                                <RotateCcw className="h-4 w-4" />
                                <span className="text-xs font-bold">Return OTP (Cancelled Order)</span>
                              </div>
                              <p className="mt-0.5 text-xs text-rose-100">
                                Share when rider hands the package back.
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {order.returnOtp.split('').map((d, i) => (
                                <span
                                  key={i}
                                  className="inline-flex h-11 w-9 items-center justify-center rounded-xl bg-white font-mono text-xl font-bold text-rose-900 tabular-nums"
                                >
                                  {d}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {isReturned && (
                        <div className="flex items-center gap-2.5 rounded-2xl bg-neutral-100 dark:bg-white/5 px-4 py-3">
                          <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                          <p className="text-sm font-bold text-neutral-900 dark:text-zinc-100">Returned to Shop (OTP Verified)</p>
                        </div>
                      )}

                      {!isHandedOver && !isReturning && !isReturned && (
                        <div className="rounded-2xl bg-neutral-950 dark:bg-[#0a0d0c] dark:border dark:border-white/10 p-4 text-white">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-1.5 text-orange-400">
                                <KeyRound className="h-4 w-4" />
                                <span className="text-xs font-bold">Pickup OTP</span>
                              </div>
                              <p className="mt-0.5 text-xs text-neutral-300">
                                Share only with the assigned rider.
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {order.pickupOtp.split('').map((d, i) => (
                                <span
                                  key={i}
                                  className="inline-flex h-11 w-9 items-center justify-center rounded-xl bg-white font-mono text-xl font-bold text-neutral-950 tabular-nums"
                                >
                                  {d}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {isHandedOver && !isReturning && !isReturned && (
                        <div className="flex items-center gap-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-emerald-900 dark:text-emerald-200">
                          <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                          <div>
                            <p className="text-sm font-bold">Ready / Handed Over</p>
                            <p className="text-xs text-emerald-800 dark:text-emerald-300">
                              Pickup OTP verified by {order.riderName}
                            </p>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* INVENTORY */}
        {tab === 'inventory' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-zinc-100">
                Menu &amp; Inventory
              </h1>
              <button
                type="button"
                onClick={() => {
                  if (showAddForm) {
                    setShowAddForm(false);
                    setEditingProduct(null);
                  } else {
                    setEditingProduct(null);
                    setShowAddForm(true);
                  }
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-4 text-sm font-bold text-white shadow-sm hover:brightness-105 active:scale-[0.97] transition cursor-pointer"
              >
                {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>{showAddForm ? t('common.close') : t('partner.addProduct')}</span>
              </button>
            </div>

            {/* Store-Wide Sale Card */}
            <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400">
                    <Percent className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold text-neutral-950 dark:text-zinc-100">Store-Wide Sale</h2>
                    <p className="text-xs text-neutral-500 dark:text-zinc-400">
                      Highlight a store sale badge on your shop card for customers near you.
                    </p>
                  </div>
                </div>
                {shop.offersDisabledByAdmin ? (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
                    <AlertTriangle className="h-3.5 w-3.5" /> Disabled by Admin
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={savingStoreSale}
                    onClick={() => void handleSaveStoreSale(!shop.storeSaleActive)}
                    className={`min-h-[38px] rounded-xl px-4 text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
                      shop.storeSaleActive
                        ? 'bg-emerald-700 text-white'
                        : 'bg-neutral-200 dark:bg-zinc-800 text-neutral-800 dark:text-zinc-200 hover:bg-neutral-300 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {shop.storeSaleActive ? `Sale LIVE (${shop.storeSalePercent ?? 0}% OFF)` : 'Enable Sale'}
                  </button>
                )}
              </div>

              {shop.offersDisabledByAdmin ? (
                <p className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-300">
                  Promotional offers for this shop are temporarily disabled by Admin due to offer policy review.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">Discount %</span>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={storeSalePercentInput}
                      onChange={(e) => setStoreSalePercentInput(e.target.value)}
                      className="min-h-[40px] w-20 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3 font-mono text-sm font-bold"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={savingStoreSale}
                    onClick={() =>
                      void handleSaveStoreSale(
                        Number(storeSalePercentInput) > 0,
                        storeSalePercentInput
                      )
                    }
                    className="min-h-[40px] rounded-xl bg-neutral-950 dark:bg-orange-600 px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    {savingStoreSale ? 'Saving...' : 'Save Sale'}
                  </button>
                  {Number(storeSalePercentInput) > 80 && (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      Warning: &gt;80% OFF may be flagged as fake offer by Admin
                    </span>
                  )}
                </div>
              )}
            </div>

            {showAddForm && (
              <VariantProductEditor
                key={editingProduct?.id || 'new-product'}
                shopCategory={getEffectiveShopMainCategory(shop)}
                initialProduct={editingProduct}
                saving={savingProduct}
                onCancel={() => {
                  setShowAddForm(false);
                  setEditingProduct(null);
                }}
                onSave={handleSaveProduct}
              />
            )}

            {productsLoading && products.length === 0 ? (
              <ProductListSkeleton count={5} />
            ) : products.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#161b19] py-14 text-center">
                <p className="text-sm font-semibold text-neutral-700 dark:text-zinc-300">
                  No items added yet. Tap &quot;Add Product&quot; to publish your catalog with pack sizes &amp; variants live to customers.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] divide-y divide-neutral-100 dark:divide-white/10">
                {products.map((product) => {
                  const isEditing = editingPriceId === product.id;
                  const variants = getProductVariants(product);
                  const primaryVar = variants[0];
                  const mrpVal = product.mrp ?? primaryVar?.mrp ?? 0;
                  const hasDiscount = mrpVal > product.price;
                  const offPct = hasDiscount ? getVariantDiscountPct(mrpVal, product.price) : 0;
                  const primaryRate = primaryVar
                    ? calcPerUnitRate(primaryVar.quantity, primaryVar.unit, primaryVar.price)
                    : null;
                  return (
                    <div
                      key={product.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {sanitizeUrl(product.imageUrl) && (
                          <img
                            src={sanitizeUrl(product.imageUrl)}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            className="h-14 w-14 shrink-0 rounded-xl border border-neutral-200 dark:border-white/10 object-cover bg-neutral-50 dark:bg-zinc-900"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          {(product.subCategory || product.childCategory) && (
                            <p className="text-[10px] font-bold uppercase tracking-wide text-orange-700 dark:text-orange-400 truncate">
                              {[product.subCategory, product.childCategory].filter(Boolean).join(' › ')}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-neutral-950 dark:text-zinc-100">{product.name}</p>
                            {hasDiscount && !product.offerDisabledByAdmin && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  offPct > 80
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300'
                                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {offPct}% OFF
                              </span>
                            )}
                            {product.requiresRx && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                <Pill className="h-3 w-3" /> Rx
                              </span>
                            )}
                            {product.isEggless && (
                              <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                Eggless
                              </span>
                            )}
                            {product.color && (
                              <span className="rounded-md bg-neutral-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700 dark:text-zinc-300">
                                {product.color}
                              </span>
                            )}
                            {hasDiscount && offPct > 80 && !product.offerDisabledByAdmin && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                <AlertTriangle className="h-3 w-3" /> Check MRP (&gt;80%)
                              </span>
                            )}
                            {product.offerDisabledByAdmin && (
                              <span className="rounded-md bg-neutral-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-neutral-500 dark:text-zinc-400">
                                Offer disabled by Admin
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-500 dark:text-zinc-400">
                            {product.unit}
                            {primaryRate ? ` (${primaryRate})` : ''}
                            {hasDiscount ? (
                              <>
                                {' '}
                                · <span className="line-through font-mono">{formatINR(mrpVal)}</span> MRP
                              </>
                            ) : null}
                            {product.description ? ` · ${product.description}` : ''}
                          </p>
                          {variants.length > 1 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {variants.map((v) => (
                                <span
                                  key={v.id}
                                  className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                    v.inStock && v.stock > 0
                                      ? 'border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0f1412] text-neutral-800 dark:text-zinc-200'
                                      : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 line-through'
                                  }`}
                                >
                                  {v.label} · {formatINR(v.price)}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const nextPrice = Number(editingPriceValue);
                              const nextMrp = editingMrpValue.trim()
                                ? Number(editingMrpValue)
                                : 0;
                              updateProductPrice(product.id, nextPrice, nextMrp > nextPrice ? nextMrp : 0)
                                .then(() => {
                                  setEditingPriceId(null);
                                  notify('Price & MRP updated', 'success');
                                })
                                .catch(() => notify('Update failed', 'error'));
                            }}
                            className="flex flex-wrap items-center gap-1.5"
                          >
                            <input
                              type="number"
                              min={1}
                              autoFocus
                              placeholder="Price"
                              value={editingPriceValue}
                              onChange={(e) => setEditingPriceValue(e.target.value)}
                              className="min-h-[40px] w-20 rounded-xl border border-neutral-950 dark:border-orange-500 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-2 font-mono text-sm font-bold"
                            />
                            <input
                              type="number"
                              min={0}
                              placeholder="MRP"
                              value={editingMrpValue}
                              onChange={(e) => setEditingMrpValue(e.target.value)}
                              className="min-h-[40px] w-20 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-2 font-mono text-sm"
                            />
                            <button
                              type="submit"
                              className="min-h-[40px] rounded-xl bg-neutral-950 dark:bg-orange-600 px-3 text-xs font-bold text-white cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPriceId(null)}
                              className="min-h-[40px] rounded-xl border border-neutral-200 dark:border-white/15 px-2.5 text-xs font-bold text-neutral-500 dark:text-zinc-400 cursor-pointer"
                            >
                              ✕
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPriceId(product.id);
                              setEditingPriceValue(String(product.price));
                              setEditingMrpValue(product.mrp ? String(product.mrp) : '');
                            }}
                            className="min-h-[40px] rounded-xl border border-neutral-200 dark:border-white/15 px-3.5 font-mono text-sm font-bold text-neutral-950 dark:text-zinc-100 tabular-nums cursor-pointer"
                          >
                            {formatINR(product.price)}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(product);
                            setShowAddForm(true);
                          }}
                          aria-label={`Edit ${product.name}`}
                          className="inline-flex h-10 items-center gap-1 rounded-xl border border-neutral-200 dark:border-white/15 px-3 text-xs font-bold text-neutral-700 dark:text-zinc-200 hover:border-neutral-950 dark:hover:border-white/40 hover:bg-neutral-50 dark:hover:bg-white/5 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleProductStock(product.id, !product.inStock)
                              .then(() =>
                                notify(
                                  product.inStock ? 'Marked Out of Stock' : 'Marked In Stock',
                                  'info'
                                )
                              )
                              .catch(() => notify('Failed to update stock', 'error'));
                          }}
                          className={`min-h-[40px] min-w-[104px] rounded-xl px-3 text-xs font-bold cursor-pointer ${
                            product.inStock
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {product.inStock ? t('common.inStock') : t('common.outOfStock')}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${product.name}`}
                          onClick={() => {
                            removeProduct(product.id)
                              .then(() => notify('Item removed', 'info'))
                              .catch(() => notify('Delete failed', 'error'));
                          }}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 dark:border-white/15 text-neutral-500 dark:text-zinc-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SHOP & KYC PROFILE */}
        {tab === 'profile' && (
          <div className="dg-fade-up mx-auto max-w-xl overflow-hidden rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] shadow-xs">
            {sanitizeUrl(kyc?.bannerPhotoUrl || shop.image) && (
              <div className="h-36 w-full overflow-hidden bg-neutral-100 dark:bg-zinc-900">
                <img
                  src={sanitizeUrl(kyc?.bannerPhotoUrl || shop.image)}
                  alt={shop.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {sanitizeUrl(kyc?.profilePhotoUrl || user.photoURL) ? (
                    <img
                      src={sanitizeUrl(kyc?.profilePhotoUrl || user.photoURL)}
                      alt="Owner"
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 shrink-0 rounded-2xl object-cover border border-neutral-200 dark:border-white/10"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-neutral-100 dark:bg-white/10">
                      <Store className="h-6 w-6 text-neutral-600 dark:text-zinc-300" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-extrabold text-neutral-950 dark:text-zinc-100 truncate">{shop.name}</h1>
                    <p className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      {shop.shopCategory || shop.category} · Approved Partner
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 rounded-md border border-sky-200 dark:border-sky-500/30 bg-sky-50/80 dark:bg-sky-950/50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-slate-900 dark:text-sky-300">
                      {getDisplayIdCode(shop.idCode, 'shop')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-white/15 px-3 text-xs font-bold text-neutral-700 dark:text-zinc-300 hover:bg-neutral-50 dark:hover:bg-white/5 active:scale-[0.97] transition cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t('common.signOut')}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowShopIdCard(true)}
                className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0f172a] to-[#334155] dark:from-[#1e293b] dark:to-[#0f172a] px-4 text-sm font-extrabold text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10 hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
              >
                <IdCard className="h-4.5 w-4.5 text-orange-300" />
                <span>Shop ID Card</span>
              </button>
              <LanguageSelector variant="card" />
              <div className="divide-y divide-neutral-100 dark:divide-white/10 text-sm">
                {(shop.city || shop.state) && (
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="text-neutral-500 dark:text-zinc-400 shrink-0">City / State</span>
                    <span className="font-semibold text-right">
                      {[shop.city, shop.state].filter(Boolean).join(', ')}
                    </span>
                  </div>
                )}
                <div className="py-2.5 flex justify-between gap-3">
                  <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Address</span>
                  <span className="font-semibold text-right">{shop.address}</span>
                </div>
                <div className="py-2.5 flex justify-between gap-3">
                  <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Payout UPI</span>
                  <span className="font-mono font-semibold truncate">{shop.upiId}</span>
                </div>
                {kyc && (
                  <>
                    <div className="py-2.5 flex justify-between gap-3">
                      <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Owner</span>
                      <span className="font-semibold text-right">{kyc.ownerName}</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-3">
                      <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Phone</span>
                      <span className="font-mono font-semibold">{kyc.phone}</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-3">
                      <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Shop Number</span>
                      <span className="font-semibold text-right">{kyc.shopNumber}</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-3">
                      <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Verified Card</span>
                      <span className="font-mono text-xs font-semibold text-right">
                        {kyc.cardType} · {kyc.cardNumber}
                      </span>
                    </div>
                    <div className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-zinc-400">KYC Docs</span>
                      <div className="flex flex-wrap justify-end gap-1.5 text-[11px] font-bold">
                        {kyc.aadhaarPhotoUrl && (
                          <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">Aadhaar ✓</span>
                        )}
                        {kyc.panPhotoUrl && (
                          <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">PAN ✓</span>
                        )}
                        {(kyc.shopLicensePhotoUrl || kyc.cardImageUrl) && (
                          <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">License ✓</span>
                        )}
                        {kyc.drugLicensePhotoUrl && (
                          <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">Drug Lic ✓</span>
                        )}
                        {kyc.fssaiPhotoUrl && (
                          <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">FSSAI ✓</span>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
              <ShopPayoutBankForm shopId={shop.id} readOnlyHeader />

              <div className="rounded-2xl border border-orange-200 dark:border-orange-500/30 bg-orange-50/60 dark:bg-orange-500/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                    <h3 className="text-sm font-extrabold text-neutral-950 dark:text-zinc-100">
                      Subscription / Platform Fee
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-orange-700 dark:text-orange-300">
                    Razorpay Locked
                  </span>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-zinc-300">
                  Pay your shop subscription or platform fee securely via Razorpay Checkout.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={subscriptionAmount}
                    onChange={(e) => setSubscriptionAmount(e.target.value)}
                    aria-label="Subscription Amount INR"
                    className="min-h-[42px] w-28 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 font-mono text-sm font-bold text-neutral-950 dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    disabled={payingSubscription}
                    onClick={() => {
                      const amt = Math.max(0, Math.round(Number(subscriptionAmount) || 0));
                      if (amt < 1) {
                        notify('Enter a valid amount (minimum ₹1).', 'error');
                        return;
                      }
                      void (async () => {
                        setPayingSubscription(true);
                        try {
                          let authToken: string | undefined;
                          try {
                            authToken = await user.getIdToken();
                          } catch {
                            authToken = undefined;
                          }
                          const res = await initiateLockedPayment({
                            purpose: 'shop_subscription',
                            referenceId: shop.id,
                            expectedAmountInr: amt,
                            description: `Shop Subscription / Platform Fee — ${shop.name}`,
                            receipt: `sub_${shop.id.slice(0, 8)}_${Date.now().toString(36)}`,
                            prefill: {
                              name: kyc?.ownerName || shop.name,
                              contact: kyc?.phone || user.phoneNumber || undefined,
                              email: kyc?.email || user.email || undefined,
                            },
                            notes: { portal: 'partner', shopId: shop.id },
                            authToken,
                          });
                          if (res.status === 'success') {
                            await recordShopSubscriptionPayment({
                              shopId: shop.id,
                              ownerUid: user.uid,
                              shopName: shop.name,
                              amount: amt,
                              provider: res.provider,
                              paymentId: res.paymentId,
                              orderId: res.orderId,
                              verified: res.verified,
                            });
                            notify(`Payment of ${formatINR(amt)} recorded (${res.paymentId})!`, 'success');
                          } else if (res.status === 'failed') {
                            notify(res.error || 'Payment failed.', 'error');
                          } else {
                            notify('Payment cancelled.', 'info');
                          }
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Payment error.', 'error');
                        } finally {
                          setPayingSubscription(false);
                        }
                      })();
                    }}
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-4 text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>{payingSubscription ? 'Opening Razorpay...' : 'Pay via Razorpay'}</span>
                  </button>
                </div>
              </div>

              <RefundRequestSection
                userId={user.uid}
                userName={kyc?.ownerName || shop.name}
                phone={kyc?.phone || user.phoneNumber || ''}
                role="shopkeeper"
              />

              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="mt-4 flex w-full min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-orange-300 dark:border-[#ff5a36]/40 bg-orange-50 dark:bg-[#ff5a36]/10 px-4 text-xs font-extrabold text-orange-900 dark:text-[#ff7a5c] hover:bg-orange-100 transition cursor-pointer"
              >
                <LifeBuoy className="h-4 w-4" />
                <span>Help &amp; Support Chat</span>
              </button>
            </div>
          </div>
        )}
        </div>
      </main>

      {/* Floating Mobile bottom nav */}
      <nav
        aria-label="Shopkeeper Navigation"
        className="fixed left-3 right-3 bottom-0 z-50 mb-[max(12px,env(safe-area-inset-bottom))] grid grid-cols-4 items-center rounded-2xl border border-neutral-200/80 dark:border-white/10 dg-glass-strong py-1 shadow-[0_8px_30px_rgba(10,10,10,0.12)] lg:hidden"
      >
        {(
          [
            { id: 'incoming', label: t('nav.liveOrders'), icon: ClipboardList, badge: pendingCount },
            { id: 'handover', label: t('nav.handover'), icon: PackageCheck, badge: activeOtpCount },
            { id: 'inventory', label: t('nav.products'), icon: Store, badge: 0 },
            { id: 'profile', label: t('nav.profile'), icon: UserCheck, badge: 0 },
          ] as const
        ).map(({ id, label, icon: Icon, badge }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold cursor-pointer transition ${
              tab === id ? 'text-[#ff5a1f]' : 'text-neutral-500 dark:text-zinc-400'
            }`}
          >
            <span className="relative">
              <Icon className="h-5 w-5" />
              {badge > 0 && (
                <span className="dg-pop absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-neutral-950 dark:bg-orange-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {badge}
                </span>
              )}
            </span>
            <span className="truncate max-w-full">{label}</span>
          </button>
        ))}
      </nav>

      <LocationPickerModal
        open={mapPickerOpen}
        initialLat={lat}
        initialLng={lng}
        initialAddress={address}
        title="Pin Exact Shop Location"
        subtitle="Riders will navigate straight to this pin for pickup."
        onConfirm={(loc) => {
          setLat(Number(loc.lat.toFixed(6)));
          setLng(Number(loc.lng.toFixed(6)));
          if (loc.address) setAddress(loc.address);
          if (loc.state) setFormState(loc.state);
          if (loc.district) setFormDistrict(loc.district);
          if (loc.city) setFormCity(loc.city);
          if (loc.pincode) setFormPincode(loc.pincode);
          if (loc.streetNumber) setStreetNumber((prev) => prev || loc.streetNumber || '');
          setMapPickerOpen(false);
          notify('Exact shop location pinned!', 'success');
        }}
        onClose={() => setMapPickerOpen(false)}
      />

      <DigitalIdCardModal
        open={showShopIdCard}
        target={
          shop
            ? {
                kind: 'shop',
                shop,
                kyc,
                fallbackPhotoUrl: user.photoURL,
              }
            : null
        }
        onClose={() => setShowShopIdCard(false)}
      />

      <HelpChatbotPanel
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        userId={user.uid}
        userName={kyc?.ownerName || shop?.name || user.displayName || 'Shop Partner'}
        userPhone={kyc?.phone || user.phoneNumber || ''}
        role="shopkeeper"
      />
    </div>
  );
};
