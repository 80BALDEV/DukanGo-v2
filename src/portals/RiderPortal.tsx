import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  IdCard,
  Images,
  IndianRupee,
  KeyRound,
  LifeBuoy,
  ListChecks,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  Power,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  calculatePickupBonus,
  calculateRainSurge,
  DEFAULT_MASTER_RATE_CARD,
} from '../utils/distanceFee';
import { computeRiderPocketSnapshot } from '../utils/orderSplit';
import { REWARI_DEFAULT_COORDS } from '../constants/categories';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../firebase/AuthContext';
import {
  assignRiderToOrder,
  assignRiderToOrderBatch,
  getRiderKyc,
  pushOrderLiveLocation,
  submitRiderRegistration,
  subscribeAvailableOrdersForRider,
  subscribeMyRider,
  subscribeMyRiderOrders,
  subscribeRateCard,
  subscribeServiceCities,
  updateRiderCoords,
  updateRiderOnlineStatus,
  updateRiderZoneStatus,
  verifyDeliveryOtp,
  verifyPickupOtp,
  verifyReturnOtp,
} from '../firebase/firestoreService';
import { checkSameRouteMatch } from '../utils/orderHelpers';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { RateCardConfig } from '../types/domain';
import { OrderDoc, RiderDoc, RiderKycDoc, ServiceCityDoc, ShopDoc } from '../types/firebase';
import { getEffectiveAccountStatus, getShopPhotoList, isPartnerBlocked } from '../utils/accountHelpers';
import {
  buildGoogleMapsDirectionsUrl,
  calcDistanceKm,
  formatCoords,
  formatINR,
  formatTime,
  interpolateCoord,
  sanitizeUrl,
  sendLocalNotification,
} from '../utils/format';
import { PhoneOtpLoginCard } from '../components/auth/PhoneOtpLoginCard';
import { CameraPhotoCapture } from '../components/media/CameraPhotoCapture';
import { ShopPhotosGalleryModal } from '../components/media/ShopPhotosGalleryModal';
import { AccountSuspendedScreen } from '../components/partner/AccountSuspendedScreen';
const LiveRouteMap = React.lazy(() =>
  import('../components/LiveRouteMap').then((m) => ({ default: m.LiveRouteMap }))
);
import { ThemeToggleButton } from '../context/ThemeContext';
import { DukanGoLogo } from '../components/DukanGoLogo';
import { PortalSkeleton } from '../components/PortalSkeleton';
import { OrderCardSkeletonList, Skeleton } from '../components/Skeleton';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { TripSummaryModal } from '../components/rider/TripSummaryModal';
import { RiderPocketTab } from '../components/rider/RiderPocketTab';
import { useLanguage } from '../i18n/LanguageContext';
import { LanguageSelector } from '../components/LanguageSelector';
const DigitalIdCardModal = React.lazy(() =>
  import('../components/DigitalIdCardModal').then((m) => ({ default: m.DigitalIdCardModal }))
);
import { HelpChatbotPanel } from '../components/support/HelpChatbotPanel';
import { RefundRequestSection } from '../components/refunds/RefundRequestSection';
import { getDisplayIdCode } from '../utils/idCode';

const ACTIVE_RIDER_CALL_STATUSES = new Set([
  'ACCEPTED',
  'RIDER_ASSIGNED',
  'PICKED_UP',
  'RETURNING_TO_SHOP',
]);
import {
  DEFAULT_CITY,
  DEFAULT_STATE,
  evaluateRiderZoneStatus,
  INDIAN_STATES,
  inferStateCity,
  normalizeCityName,
  normalizeDistrictName,
  normalizeStateName,
  reverseGeocodeWithRegion,
  RIDER_OUT_OF_ZONE_MESSAGE,
} from '../utils/location';

type RiderTab = 'requests' | 'active' | 'earnings' | 'profile';

export const RiderPortal: React.FC = () => {
  const { user, authReady, signOutUser } = useAuth();
  const { notify } = useToast();
  const { t } = useLanguage();

  const [riderLoading, setRiderLoading] = useState(false);
  const [hasLoadedRider, setHasLoadedRider] = useState(false);
  const [rider, setRider] = useState<RiderDoc | null>(null);
  const [kyc, setKyc] = useState<RiderKycDoc | null>(null);
  const [editingRejected, setEditingRejected] = useState(false);

  // Registration / KYC form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [vehicleModel, setVehicleModel] = useState('Honda Activa');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licensePhotoUrl, setLicensePhotoUrl] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarPhotoUrl, setAadhaarPhotoUrl] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [panPhotoUrl, setPanPhotoUrl] = useState('');
  const [rcNumber, setRcNumber] = useState('');
  const [rcPhotoUrl, setRcPhotoUrl] = useState('');
  const [area, setArea] = useState('');
  const [formState, setFormState] = useState(DEFAULT_STATE);
  const [formDistrict, setFormDistrict] = useState('');
  const [formCity, setFormCity] = useState(DEFAULT_CITY);
  const [riderLat] = useState(REWARI_DEFAULT_COORDS.lat);
  const [riderLng] = useState(REWARI_DEFAULT_COORDS.lng);
  const [idCardUrl, setIdCardUrl] = useState('');
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const prevAvailableRef = useRef<Set<string>>(new Set());
  const availableInitRef = useRef(false);
  const prevReturningRef = useRef<Set<string>>(new Set());
  const riderIsOnlineRef = useRef(false);
  const riderOutOfZoneRef = useRef(false);
  const riderUidRef = useRef<string | null>(null);
  const riderRef = useRef<RiderDoc | null>(null);
  const serviceCitiesRef = useRef<ServiceCityDoc[]>([]);
  const myOrdersRef = useRef<OrderDoc[]>([]);
  const lastZoneCheckRef = useRef<number>(0);
  const lastPinLookupRef = useRef<number>(0);
  const lastObservedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const deferredOutOfZoneRef = useRef<boolean>(false);

  // Live operational state
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_MASTER_RATE_CARD);
  const [serviceCities, setServiceCities] = useState<ServiceCityDoc[]>([]);
  const [availableOrders, setAvailableOrders] = useState<OrderDoc[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [myOrders, setMyOrders] = useState<OrderDoc[]>([]);
  const [tab, setTab] = useState<RiderTab>('requests');
  const [zoneChecking, setZoneChecking] = useState(false);
  const [outOfZoneBanner, setOutOfZoneBanner] = useState<string | null>(null);

  // OTP inputs & Trip summary
  const [pickupOtpInput, setPickupOtpInput] = useState<Record<string, string>>({});
  const [deliveryOtpInput, setDeliveryOtpInput] = useState<Record<string, string>>({});
  const [returnOtpInput, setReturnOtpInput] = useState<Record<string, string>>({});
  const [otpError, setOtpError] = useState<Record<string, string>>({});
  const [tripSummaryOrder, setTripSummaryOrder] = useState<OrderDoc | null>(null);
  const [busyOrders, setBusyOrders] = useState<Record<string, 'assign' | 'pickup' | 'delivery'>>({});
  const busyOrdersRef = useRef<Set<string>>(new Set());

  // GPS watcher refs
  const [gpsOrderId, setGpsOrderId] = useState<string | null>(null);
  const lastGpsPushRef = useRef<number>(0);
  const [removedByAdmin, setRemovedByAdmin] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [showIdCard, setShowIdCard] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpOrder, setHelpOrder] = useState<OrderDoc | null>(null);
  const [galleryShop, setGalleryShop] = useState<{ shopName: string; photos: string[] } | null>(null);
  const [loadingShopPhotosId, setLoadingShopPhotosId] = useState<string | null>(null);
  const handleViewShopPhotos = async (order: OrderDoc) => {
    setLoadingShopPhotosId(order.id);
    try {
      const snap = await getDoc(doc(db, 'shops', order.shopId));
      const data = snap.exists() ? (snap.data() as ShopDoc) : null;
      const photos = getShopPhotoList(data, null);
      if (photos.length === 0) {
        notify('No shop photos uploaded for this store yet.', 'info');
        return;
      }
      setGalleryShop({ shopName: order.shopName, photos });
    } catch {
      notify('Could not load shop photos right now.', 'error');
    } finally {
      setLoadingShopPhotosId(null);
    }
  };
  const hadRiderRef = useRef(false);
  const prevStatusRef = useRef<string | null>(null);
  const prevOnlineRef = useRef<boolean | null>(null);

  useEffect(() => {
    riderRef.current = rider;
    riderIsOnlineRef.current = Boolean(rider?.isOnline);
    riderOutOfZoneRef.current = Boolean(rider?.outOfZone);
    riderUidRef.current = rider?.uid ?? null;
  }, [rider]);

  useEffect(() => {
    serviceCitiesRef.current = serviceCities;
  }, [serviceCities]);

  useEffect(() => {
    myOrdersRef.current = myOrders;
  }, [myOrders]);

  // Live subscription to rider profile (flips immediately when Admin approves!)
  useEffect(() => {
    if (!authReady || !user) {
      setRider(null);
      setKyc(null);
      setHasLoadedRider(false);
      setRemovedByAdmin(false);
      hadRiderRef.current = false;
      prevStatusRef.current = null;
      prevOnlineRef.current = null;
      return;
    }

    setRiderLoading(true);
    let active = true;

    const unsubRider = subscribeMyRider(
      user.uid,
      (nextRider) => {
        if (!active) return;
        if (nextRider) {
          hadRiderRef.current = true;
          setRemovedByAdmin(false);
          if (
            prevStatusRef.current &&
            prevStatusRef.current !== nextRider.approvalStatus
          ) {
            if (nextRider.approvalStatus === 'BLOCKED') {
              notify('Aapka account Admin ne Block kar diya hai.', 'error');
            } else if (nextRider.approvalStatus === 'REJECTED') {
              notify('Aapki Rider KYC Admin ne Reject kar di hai.', 'error');
            } else if (nextRider.approvalStatus === 'APPROVED') {
              notify('Badhai ho! Aapka Rider account Admin ne Approve / Active kar diya!', 'success');
            }
          } else if (
            prevOnlineRef.current === true &&
            nextRider.isOnline === false &&
            nextRider.approvalStatus === 'APPROVED'
          ) {
            notify('Aapki Rider ID ab Offline / Paused hai.', 'info');
          }
          prevStatusRef.current = nextRider.approvalStatus;
          prevOnlineRef.current = nextRider.isOnline;
        } else if (hadRiderRef.current) {
          setRemovedByAdmin(true);
          prevStatusRef.current = null;
          prevOnlineRef.current = null;
          notify('Admin ne aapka Rider account remove / delete kar diya hai.', 'error');
        }
        setRider(nextRider);
        setHasLoadedRider(true);
        setRiderLoading(false);
        if (!nextRider) {
          setFullName((v) => v || user.displayName || '');
          setPhone((v) => v || user.phoneNumber || '');
          setEmail((v) => v || user.email || '');
          setProfilePhotoUrl((v) => v || user.photoURL || '');
        }
      },
      () => {
        if (!active) return;
        setHasLoadedRider(true);
        setRiderLoading(false);
      }
    );

    getRiderKyc(user.uid)
      .then((existingKyc) => {
        if (!active || !existingKyc) return;
        setKyc(existingKyc);
        setFullName(existingKyc.fullName);
        setEmail(existingKyc.email || user.email || '');
        setPhone(existingKyc.phone || user.phoneNumber || '');
        setVehicleNumber(existingKyc.vehicleNumber);
        setLicenseNumber(existingKyc.licenseNumber);
        setLicensePhotoUrl(existingKyc.licensePhotoUrl || existingKyc.idCardUrl || '');
        setAadhaarNumber(existingKyc.aadhaarNumber || '');
        setAadhaarPhotoUrl(existingKyc.aadhaarPhotoUrl || '');
        setPanNumber(existingKyc.panNumber || '');
        setPanPhotoUrl(existingKyc.panPhotoUrl || '');
        setRcNumber(existingKyc.rcNumber || existingKyc.vehicleNumber || '');
        setRcPhotoUrl(existingKyc.rcPhotoUrl || '');
        setIdCardUrl(existingKyc.idCardUrl || '');
        setProfilePhotoUrl(existingKyc.profilePhotoUrl || user.photoURL || '');
      })
      .catch(() => {
        // Ignore if not registered yet
      });

    const unsubRate = subscribeRateCard(setRateCard);
    const unsubCities = subscribeServiceCities(setServiceCities);

    return () => {
      active = false;
      unsubRider();
      unsubRate();
      unsubCities();
    };
  }, [authReady, user]);

  // Pre-fill rejected rider details when editing to resubmit
  useEffect(() => {
    if (rider && editingRejected) {
      setFullName((v) => v || rider.name);
      setArea(rider.area || '');
      const region = inferStateCity({
        state: rider.state,
        city: rider.city,
        address: rider.area,
      });
      setFormState(region.state);
      setFormDistrict(rider.district || '');
      setFormCity(region.city);
      const parts = rider.vehicle?.split('·');
      if (parts && parts.length > 1) {
        setVehicleModel(parts.slice(1).join('·').trim());
      }
      if (rider.photoUrl) setProfilePhotoUrl((v) => v || rider.photoUrl || '');
    }
  }, [rider, editingRejected]);

  const authUid = user?.uid;
  const riderUid = rider?.uid;
  const riderApprovalStatus = rider?.approvalStatus;

  // Subscribe to live delivery requests & rider's own orders once APPROVED
  useEffect(() => {
    if (!authReady || !authUid || !riderUid || riderApprovalStatus !== 'APPROVED') {
      availableInitRef.current = false;
      return;
    }
    availableInitRef.current = false;
    prevAvailableRef.current = new Set();

    setRequestsLoading(true);
    const u1 = subscribeAvailableOrdersForRider((list) => {
      const prev = prevAvailableRef.current;
      const initialized = availableInitRef.current;
      const next = new Set<string>();
      list.forEach((o) => {
        next.add(o.id);
        if (
          initialized &&
          !prev.has(o.id) &&
          riderIsOnlineRef.current &&
          !riderOutOfZoneRef.current
        ) {
          sendLocalNotification(
            `New Delivery Request (${o.orderNumber})`,
            `Pickup: ${o.shopName} · Earn ₹${o.riderEarningAmount ?? o.riderEarning} (${o.paymentMode === 'COD' ? 'COD' : 'PREPAID'})`
          );
        }
      });
      prevAvailableRef.current = next;
      availableInitRef.current = true;
      setAvailableOrders(list);
      setRequestsLoading(false);
    });
    const u2 = subscribeMyRiderOrders(authUid, (list) => {
      const prevRet = prevReturningRef.current;
      const nextRet = new Set<string>();
      list.forEach((o) => {
        if (o.status === 'RETURNING_TO_SHOP') {
          nextRet.add(o.id);
          if (!prevRet.has(o.id)) {
            sendLocalNotification(
              `ORDER CANCELLED — Return ${o.orderNumber}`,
              `Customer cancelled after pickup. Return package to ${o.shopName}.`
            );
          }
        }
      });
      prevReturningRef.current = nextRet;
      setMyOrders(list);
    });
    return () => {
      u1();
      u2();
    };
  }, [authReady, authUid, riderUid, riderApprovalStatus]);

  // Auto-enable live GPS streaming whenever rider has an active order (so customer always sees rider live!)
  useEffect(() => {
    const active = myOrders.find(
      (o) =>
        o.status === 'RIDER_ASSIGNED' ||
        o.status === 'PICKED_UP' ||
        o.status === 'RETURNING_TO_SHOP'
    );
    if (active && gpsOrderId !== active.id) {
      setGpsOrderId(active.id);
    }
  }, [myOrders, gpsOrderId]);

  // Live geolocation sharing throttled >= 3.5s when active (uses refs to avoid watcher restart churn)
  useEffect(() => {
    if (!gpsOrderId || !riderUidRef.current) return;
    const initialOrder = myOrdersRef.current.find((o) => o.id === gpsOrderId);
    if (
      !initialOrder ||
      (initialOrder.status !== 'RIDER_ASSIGNED' &&
        initialOrder.status !== 'PICKED_UP' &&
        initialOrder.status !== 'RETURNING_TO_SHOP')
    ) {
      setGpsOrderId(null);
      return;
    }

    let watchId: number | null = null;
    if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const activeOrder = myOrdersRef.current.find((o) => o.id === gpsOrderId);
          const currentUid = riderUidRef.current;
          if (
            !activeOrder ||
            !currentUid ||
            (activeOrder.status !== 'RIDER_ASSIGNED' &&
              activeOrder.status !== 'PICKED_UP' &&
              activeOrder.status !== 'RETURNING_TO_SHOP')
          ) {
            setGpsOrderId(null);
            return;
          }
          const now = Date.now();
          if (now - lastGpsPushRef.current < 3500) return;
          lastGpsPushRef.current = now;
          const nextLat = pos.coords.latitude;
          const nextLng = pos.coords.longitude;
          const totalDist = Math.max(0.2, activeOrder.distanceKm);
          const remDist = calcDistanceKm(
            { lat: nextLat, lng: nextLng },
            activeOrder.status === 'RETURNING_TO_SHOP'
              ? { lat: activeOrder.shopLat, lng: activeOrder.shopLng }
              : { lat: activeOrder.customerLat, lng: activeOrder.customerLng }
          );
          const pct = Math.max(5, Math.min(95, Math.round((1 - remDist / totalDist) * 100)));
          void pushOrderLiveLocation(activeOrder.id, nextLat, nextLng, pct, true);
          void updateRiderCoords(currentUid, nextLat, nextLng);
        },
        () => {
          // Safe silent fallback if desktop iframe blocks GPS
        },
        { enableHighAccuracy: true, maximumAge: 3000 }
      );
    }

    return () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [gpsOrderId]);

  const checkLiveCoordsAgainstZone = async (
    targetRider: RiderDoc,
    lat: number,
    lng: number,
    allowReverseGeocode = true
  ): Promise<{ inZone: boolean; status: string }> => {
    const cities = serviceCitiesRef.current;
    let check = evaluateRiderZoneStatus({
      rider: targetRider,
      serviceCities: cities,
      lat,
      lng,
      pincode: targetRider.pincode,
    });
    if (check.needsPincode && allowReverseGeocode) {
      const geo = await reverseGeocodeWithRegion(lat, lng);
      check = evaluateRiderZoneStatus({
        rider: targetRider,
        serviceCities: cities,
        lat,
        lng,
        pincode: geo.pincode,
      });
    }
    return { inZone: check.inZone, status: check.status };
  };

  // Live background GPS zone monitor while rider is ONLINE.
  // Never interrupts active deliveries — defers outOfZone pause until delivery finishes.
  const riderOnlineFlag = Boolean(rider?.isOnline);
  useEffect(() => {
    if (
      !authReady ||
      !riderUid ||
      riderApprovalStatus !== 'APPROVED' ||
      !riderOnlineFlag ||
      !navigator.geolocation
    ) {
      return;
    }

    let cancelled = false;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (cancelled) return;
        const currentRider = riderRef.current;
        if (!currentRider || !currentRider.isOnline) return;
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        lastObservedCoordsRef.current = { lat, lng };

        const now = Date.now();
        if (now - lastZoneCheckRef.current < 15_000) return;
        lastZoneCheckRef.current = now;

        const hasActiveTrip = myOrdersRef.current.some(
          (o) =>
            o.status === 'RIDER_ASSIGNED' ||
            o.status === 'PICKED_UP' ||
            o.status === 'RETURNING_TO_SHOP'
        );

        const canReverseGeocode = now - lastPinLookupRef.current >= 30_000;
        if (canReverseGeocode) lastPinLookupRef.current = now;

        void checkLiveCoordsAgainstZone(currentRider, lat, lng, canReverseGeocode).then(
          (res) => {
            if (cancelled) return;
            if (!res.inZone) {
              if (hasActiveTrip) {
                // Do not interrupt an active delivery; apply pause after completion
                deferredOutOfZoneRef.current = true;
                return;
              }
              deferredOutOfZoneRef.current = false;
              setOutOfZoneBanner(RIDER_OUT_OF_ZONE_MESSAGE);
              if (!currentRider.outOfZone) {
                notify(RIDER_OUT_OF_ZONE_MESSAGE, 'error');
                void updateRiderZoneStatus(currentRider.uid, {
                  outOfZone: true,
                  lat,
                  lng,
                });
              }
            } else {
              deferredOutOfZoneRef.current = false;
              setOutOfZoneBanner(null);
              if (currentRider.outOfZone) {
                notify('Aap zone ke andar aa gaye hain. Orders phir se chalu ho gaye!', 'success');
                void updateRiderZoneStatus(currentRider.uid, {
                  outOfZone: false,
                  lat,
                  lng,
                });
              }
            }
          }
        );
      },
      () => {
        // Silent fallback if browser/iframe blocks background GPS watch
      },
      { enableHighAccuracy: true, maximumAge: 10_000 }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [authReady, riderUid, riderApprovalStatus, riderOnlineFlag]);

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submittingKyc) return;
    const activePhone = user.phoneNumber || phone;
    if (activePhone.trim().length < 6) {
      notify('Please enter a valid mobile number.', 'error');
      return;
    }
    if (vehicleNumber.trim().length < 4 || licenseNumber.trim().length < 4) {
      notify('Please enter valid bike & driving license numbers.', 'error');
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
      notify('Please click your live Rider Selfie photo.', 'error');
      return;
    }
    if (!aadhaarPhotoUrl || !panPhotoUrl || !licensePhotoUrl || !rcPhotoUrl) {
      notify('Please capture photos of Aadhaar, PAN, Bike License & Bike RC.', 'error');
      return;
    }
    setSubmittingKyc(true);
    try {
      const isResubmit = Boolean(rider && rider.approvalStatus === 'REJECTED');
      await submitRiderRegistration(
        user.uid,
        {
          fullName,
          email: email || user.email || '',
          phone: activePhone,
          profilePhotoUrl,
          vehicleModel,
          vehicleNumber,
          licenseNumber,
          area: area.trim() || normalizeCityName(formCity),
          state: normalizeStateName(formState),
          district: normalizeDistrictName(formDistrict),
          city: normalizeCityName(formCity),
          idCardUrl: licensePhotoUrl || idCardUrl,
          aadhaarNumber,
          aadhaarPhotoUrl,
          panNumber: panNumber.toUpperCase(),
          panPhotoUrl,
          licensePhotoUrl,
          rcNumber: (rcNumber || vehicleNumber).toUpperCase(),
          rcPhotoUrl,
          lat: riderLat,
          lng: riderLng,
        },
        isResubmit
      );
      const savedKyc = await getRiderKyc(user.uid);
      if (savedKyc) setKyc(savedKyc);
      setEditingRejected(false);
      notify('Rider KYC submitted with all photos! Waiting for Admin approval.', 'success');
    } catch {
      notify('Could not submit KYC. Please check all fields.', 'error');
    } finally {
      setSubmittingKyc(false);
    }
  };

  const pocketSnapshot = useMemo(
    () =>
      computeRiderPocketSnapshot({
        completedOrdersCount: rider?.completedOrdersCount ?? 0,
        disputesCount: rider?.disputesCount ?? 0,
        pocketBalance: rider?.pocketBalance ?? 0,
      }),
    [rider?.completedOrdersCount, rider?.disputesCount, rider?.pocketBalance]
  );

  const activeTrips = useMemo(
    () =>
      myOrders.filter(
        (o) =>
          o.status === 'RIDER_ASSIGNED' ||
          o.status === 'PICKED_UP' ||
          o.status === 'RETURNING_TO_SHOP'
      ),
    [myOrders]
  );

  const rankedRequests = useMemo(() => {
    if (!rider || rider.outOfZone) return [];
    const activeRainSurge = calculateRainSurge(rateCard);
    return availableOrders
      .map((order) => {
        const myDistanceKm = calcDistanceKm(
          { lat: rider.lat, lng: rider.lng },
          { lat: order.shopLat, lng: order.shopLng }
        );
        const pickupInfo = calculatePickupBonus(myDistanceKm, rateCard);
        const isCod = order.paymentMode === 'COD';
        const codBlocked =
          isCod &&
          (pocketSnapshot.tier.prepaidOnly ||
            pocketSnapshot.availableCashLimit < order.subtotal);
        const basePay = order.riderBaseDeliveryPay ?? order.riderEarning;
        const rainSurge = order.rainSurge ?? activeRainSurge;
        const estimatedEarning = basePay + pickupInfo.pickupBonus + rainSurge;
        const sameRoute = checkSameRouteMatch(activeTrips, order);
        return {
          order,
          myDistanceKm,
          pickupInfo,
          rainSurge,
          estimatedEarning,
          isCod,
          codBlocked,
          isNearestMatch: order.matchedRiderId === rider.uid,
          sameRoute,
        };
      })
      .sort((a, b) => {
        // Case B: Prioritize orders along the same road/colony/drop area as active trip FIRST
        if (a.sameRoute.matched !== b.sameRoute.matched) {
          return a.sameRoute.matched ? -1 : 1;
        }
        return a.myDistanceKm - b.myDistanceKm;
      });
  }, [availableOrders, activeTrips, rider, rateCard, pocketSnapshot]);

  // Case A: Group linked sub-orders (shared parentOrderId OR same customerId with shops <= 1.5 km apart)
  const requestBatches = useMemo(() => {
    const used = new Set<string>();
    const batches: {
      batchKey: string;
      items: typeof rankedRequests;
      isMultiOrder: boolean;
      totalEarning: number;
      hasSameRoute: boolean;
      sameRouteLabel: string;
    }[] = [];

    for (const entry of rankedRequests) {
      if (used.has(entry.order.id)) continue;
      const group = [entry];
      used.add(entry.order.id);

      for (const cand of rankedRequests) {
        if (used.has(cand.order.id)) continue;
        const sameParent = Boolean(
          entry.order.parentOrderId &&
            cand.order.parentOrderId &&
            entry.order.parentOrderId === cand.order.parentOrderId
        );
        const sameCustomerNearby =
          entry.order.customerId === cand.order.customerId &&
          calcDistanceKm(
            { lat: entry.order.shopLat, lng: entry.order.shopLng },
            { lat: cand.order.shopLat, lng: cand.order.shopLng }
          ) <= 1.5;

        if (sameParent || sameCustomerNearby) {
          group.push(cand);
          used.add(cand.order.id);
        }
      }

      const routeHit = group.find((g) => g.sameRoute.matched);
      batches.push({
        batchKey: group.map((g) => g.order.id).join('__'),
        items: group,
        isMultiOrder: group.length > 1,
        totalEarning: group.reduce((s, g) => s + g.estimatedEarning, 0),
        hasSameRoute: Boolean(routeHit),
        sameRouteLabel: routeHit?.sameRoute.label || '',
      });
    }

    return batches.sort((a, b) => {
      if (a.hasSameRoute !== b.hasSameRoute) return a.hasSameRoute ? -1 : 1;
      if (a.isMultiOrder !== b.isMultiOrder) return a.isMultiOrder ? -1 : 1;
      return a.items[0].myDistanceKm - b.items[0].myDistanceKm;
    });
  }, [rankedRequests]);

  const activeBatchInfoByOrderId = useMemo(() => {
    const map = new Map<string, { siblings: OrderDoc[]; index: number; total: number }>();
    const activeDeliveries = activeTrips.filter(
      (o) => o.status === 'RIDER_ASSIGNED' || o.status === 'PICKED_UP'
    );
    const parentGroups = new Map<string, OrderDoc[]>();
    for (const o of activeDeliveries) {
      const key = o.parentOrderId || `cust_${o.customerId}`;
      const list = parentGroups.get(key) || [];
      list.push(o);
      parentGroups.set(key, list);
    }
    parentGroups.forEach((group) => {
      if (group.length > 1) {
        group.forEach((o, idx) => {
          map.set(o.id, { siblings: group, index: idx + 1, total: group.length });
        });
      }
    });
    return map;
  }, [activeTrips]);

  const completedTrips = useMemo(
    () =>
      myOrders.filter((o) => o.status === 'DELIVERED' || o.status === 'RETURNED_TO_SHOP'),
    [myOrders]
  );

  const totalTripEarnings = useMemo(
    () =>
      completedTrips.reduce(
        (sum, order) => sum + (order.riderEarningAmount ?? order.riderEarning),
        0
      ),
    [completedTrips]
  );

  const returningAlertCount = activeTrips.filter((o) => o.status === 'RETURNING_TO_SHOP').length;
  const isOutOfZoneActive = Boolean(rider?.outOfZone || outOfZoneBanner);

  // If rider drifted outside zone during an active delivery, apply pause once all active trips complete
  useEffect(() => {
    if (!rider || !rider.isOnline || activeTrips.length > 0 || !deferredOutOfZoneRef.current) {
      return;
    }
    const coords = lastObservedCoordsRef.current || { lat: rider.lat, lng: rider.lng };
    deferredOutOfZoneRef.current = false;
    void checkLiveCoordsAgainstZone(rider, coords.lat, coords.lng, true).then((res) => {
      if (!res.inZone) {
        setOutOfZoneBanner(RIDER_OUT_OF_ZONE_MESSAGE);
        notify(RIDER_OUT_OF_ZONE_MESSAGE, 'error');
        void updateRiderZoneStatus(rider.uid, {
          outOfZone: true,
          lat: coords.lat,
          lng: coords.lng,
        });
      }
    });
  }, [activeTrips.length, rider]);

  const handleToggleOnline = async () => {
    if (!rider || rider.approvalStatus !== 'APPROVED' || zoneChecking) return;
    if (rider.isOnline) {
      try {
        await updateRiderOnlineStatus(rider.uid, false);
        notify('You are now Offline', 'info');
      } catch {
        notify('Could not update online status.', 'error');
      }
      return;
    }

    if (pocketSnapshot.shouldAutoOffline) {
      notify(
        `Available Cash Limit is ${formatINR(pocketSnapshot.availableCashLimit)}. Deposit COD cash in Pocket tab before going Online.`,
        'error'
      );
      setTab('earnings');
      return;
    }

    if (!navigator.geolocation) {
      notify('GPS location is required to verify your delivery zone before going Online.', 'error');
      return;
    }

    setZoneChecking(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10_000,
          maximumAge: 10_000,
        });
      });
      const liveLat = Number(pos.coords.latitude.toFixed(6));
      const liveLng = Number(pos.coords.longitude.toFixed(6));
      lastObservedCoordsRef.current = { lat: liveLat, lng: liveLng };
      lastZoneCheckRef.current = Date.now();

      const res = await checkLiveCoordsAgainstZone(rider, liveLat, liveLng, true);
      if (!res.inZone) {
        setOutOfZoneBanner(RIDER_OUT_OF_ZONE_MESSAGE);
        notify(RIDER_OUT_OF_ZONE_MESSAGE, 'error');
        await updateRiderZoneStatus(rider.uid, {
          outOfZone: true,
          lat: liveLat,
          lng: liveLng,
          pauseOnline: true,
        });
        return;
      }

      setOutOfZoneBanner(null);
      deferredOutOfZoneRef.current = false;
      await updateRiderOnlineStatus(rider.uid, true, {
        outOfZone: false,
        lat: liveLat,
        lng: liveLng,
      });
      notify('You are now Online and ready for orders', 'success');
    } catch (err) {
      const geoErr = err as GeolocationPositionError | undefined;
      if (geoErr && typeof geoErr.code === 'number') {
        notify(
          'Please allow GPS location access to verify your delivery zone and go Online.',
          'error'
        );
      } else {
        notify('Could not update online status.', 'error');
      }
    } finally {
      setZoneChecking(false);
    }
  };

  const handleAcceptRequest = async (order: OrderDoc) => {
    if (!rider || busyOrdersRef.current.has(order.id)) return;
    if (rider.outOfZone) {
      setOutOfZoneBanner(RIDER_OUT_OF_ZONE_MESSAGE);
      notify(RIDER_OUT_OF_ZONE_MESSAGE, 'error');
      return;
    }
    busyOrdersRef.current.add(order.id);
    setBusyOrders((prev) => ({ ...prev, [order.id]: 'assign' }));
    try {
      await assignRiderToOrder(order, rider, kyc?.phone || '', rateCard, serviceCities);
      notify(`Accepted ${order.orderNumber}! Head to ${order.shopName}.`, 'success');
      setTab('active');
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Order may have already been accepted by another rider.',
        'error'
      );
    } finally {
      busyOrdersRef.current.delete(order.id);
      setBusyOrders((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleAcceptBatch = async (ordersInBatch: OrderDoc[]) => {
    if (!rider || ordersInBatch.length === 0) return;
    if (rider.outOfZone) {
      setOutOfZoneBanner(RIDER_OUT_OF_ZONE_MESSAGE);
      notify(RIDER_OUT_OF_ZONE_MESSAGE, 'error');
      return;
    }
    const leadId = ordersInBatch[0].id;
    if (busyOrdersRef.current.has(leadId)) return;
    ordersInBatch.forEach((o) => busyOrdersRef.current.add(o.id));
    setBusyOrders((prev) => {
      const next = { ...prev };
      ordersInBatch.forEach((o) => {
        next[o.id] = 'assign';
      });
      return next;
    });
    try {
      const res = await assignRiderToOrderBatch(
        ordersInBatch,
        rider,
        kyc?.phone || '',
        rateCard,
        serviceCities
      );
      if (res.assigned.length > 0) {
        notify(
          `Accepted Multi-Order Batch (${res.assigned.length} pickup${res.assigned.length > 1 ? 's' : ''})! Verify Pickup OTP at each shop.`,
          'success'
        );
        setTab('active');
      }
      if (res.failed.length > 0) {
        notify(
          `${res.failed.length} order(s) unavailable: ${res.failed[0].reason}`,
          'info'
        );
      }
    } finally {
      ordersInBatch.forEach((o) => busyOrdersRef.current.delete(o.id));
      setBusyOrders((prev) => {
        const next = { ...prev };
        ordersInBatch.forEach((o) => {
          delete next[o.id];
        });
        return next;
      });
    }
  };

  const handlePickupVerify = async (order: OrderDoc) => {
    if (busyOrdersRef.current.has(order.id)) return;
    const code = pickupOtpInput[order.id] || '';
    busyOrdersRef.current.add(order.id);
    setBusyOrders((prev) => ({ ...prev, [order.id]: 'pickup' }));
    try {
      const res = await verifyPickupOtp(order, code);
      setOtpError((prev) => ({
        ...prev,
        [order.id]: res.ok ? '' : res.error || 'Invalid Pickup OTP',
      }));
      if (res.ok) {
        notify('Pickup OTP verified! Head to drop location.', 'success');
      }
    } catch {
      notify('Failed to verify Pickup OTP.', 'error');
    } finally {
      busyOrdersRef.current.delete(order.id);
      setBusyOrders((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleStepRouteProgress = async (order: OrderDoc) => {
    const isReturning = order.status === 'RETURNING_TO_SHOP';
    const nextPct = isReturning
      ? Math.max(0, order.routeProgress - 20)
      : Math.min(95, order.routeProgress + 20);
    const nextPt = interpolateCoord(
      { lat: order.shopLat, lng: order.shopLng },
      { lat: order.customerLat, lng: order.customerLng },
      nextPct
    );
    await pushOrderLiveLocation(order.id, nextPt.lat, nextPt.lng, nextPct, true);
  };

  const handleDeliveryVerify = async (order: OrderDoc) => {
    if (busyOrdersRef.current.has(order.id)) return;
    const code = deliveryOtpInput[order.id] || '';
    busyOrdersRef.current.add(order.id);
    setBusyOrders((prev) => ({ ...prev, [order.id]: 'delivery' }));
    try {
      const res = await verifyDeliveryOtp(order, code, rateCard);
      setOtpError((prev) => ({
        ...prev,
        [order.id]: res.ok ? '' : res.error || 'Invalid Delivery OTP',
      }));
      if (res.ok && res.completedOrder) {
        setGpsOrderId(null);
        setTripSummaryOrder(res.completedOrder);
        if (res.autoOfflined) {
          notify(
            'Auto-Offline: Cash limit reached. Deposit collected COD cash in the Pocket tab to go back Online.',
            'error'
          );
        }
      }
    } catch {
      notify('Failed to complete delivery.', 'error');
    } finally {
      busyOrdersRef.current.delete(order.id);
      setBusyOrders((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleReturnVerify = async (order: OrderDoc) => {
    const code = returnOtpInput[order.id] || '';
    try {
      const res = await verifyReturnOtp(order, code, rateCard);
      setOtpError((prev) => ({
        ...prev,
        [order.id]: res.ok ? '' : res.error || 'Invalid Return OTP',
      }));
      if (res.ok && res.completedOrder) {
        setGpsOrderId(null);
        setTripSummaryOrder(res.completedOrder);
      }
    } catch {
      notify('Failed to confirm return to shop.', 'error');
    }
  };

  if (!authReady || (user && riderLoading && !hasLoadedRider)) {
    return <PortalSkeleton portal="rider" />;
  }

  if (!user) {
    return <PhoneOtpLoginCard portal="rider" />;
  }

  if (!rider || editingRejected) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 dark:bg-[#0d1110] px-3 sm:px-4 py-6 sm:py-8 pt-safe pb-safe pl-safe pr-safe">
        <form
          onSubmit={handleSubmitKyc}
          className="dg-fade-up mx-auto my-auto w-full max-w-xl rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-[#161b19] backdrop-blur-md p-5 sm:p-8 shadow-xl space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {sanitizeUrl(profilePhotoUrl) ? (
                <img
                  src={sanitizeUrl(profilePhotoUrl)}
                  alt="Rider"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 rounded-2xl object-cover border border-neutral-200 dark:border-white/10 shadow-xs"
                />
              ) : (
                <DukanGoLogo size="md" className="shrink-0" />
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-neutral-950 dark:text-zinc-100 truncate">
                  {editingRejected ? 'Resubmit Rider KYC' : t('rider.registrationTitle')}
                </h1>
                <p className="text-xs text-neutral-600 dark:text-zinc-400 leading-relaxed">
                  Once Admin approves your KYC, you can go online &amp; accept orders in your city immediately.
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

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Full Name *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Verified Mobile Number *</span>
              <input
                type="tel"
                required
                readOnly={Boolean(user.phoneNumber)}
                minLength={6}
                maxLength={24}
                value={user.phoneNumber || phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98965 00000"
                className={`mt-1 min-h-[44px] w-full rounded-xl border px-3.5 font-mono text-sm ${
                  user.phoneNumber
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold'
                    : 'border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100'
                }`}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Email (optional)</span>
              <input
                type="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rider@example.com"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">{t('partner.stateLabel')} *</span>
              <select
                required
                value={formState}
                onChange={(e) => setFormState(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3 text-sm font-medium"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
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
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
                District (optional)
              </span>
              <input
                type="text"
                maxLength={80}
                value={formDistrict}
                onChange={(e) => setFormDistrict(e.target.value)}
                placeholder="e.g. Rewari"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
                Address / Area (optional)
              </span>
              <input
                type="text"
                maxLength={160}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Main Market & Model Town"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm"
              />
              <span className="mt-1 block text-[11px] text-neutral-500 dark:text-zinc-400">
                Live GPS is only used during active deliveries so customers can track your route.
              </span>
            </label>

            <div className="sm:col-span-2 border-t border-neutral-100 dark:border-white/10 pt-3">
              <p className="text-xs font-bold text-neutral-950 dark:text-zinc-100">
                1. Aadhaar Card &amp; PAN Card (Number + Live Photo)
              </p>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Aadhaar Number *</span>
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

            <div className="sm:col-span-2 border-t border-neutral-100 dark:border-white/10 pt-3">
              <p className="text-xs font-bold text-neutral-950 dark:text-zinc-100">
                2. Bike Driving License &amp; Bike RC (Number + Live Photo)
              </p>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Bike Model *</span>
              <input
                type="text"
                required
                maxLength={60}
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Honda Activa / Splendor"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Bike RC / Number Plate *</span>
              <input
                type="text"
                required
                minLength={4}
                maxLength={40}
                value={vehicleNumber}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setVehicleNumber(val);
                  setRcNumber(val);
                }}
                placeholder="HR 36 AB 4821"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm uppercase"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Driving License Number *</span>
              <input
                type="text"
                required
                minLength={4}
                maxLength={60}
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                placeholder="HR36 20210012345"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-950 dark:text-zinc-100 px-3.5 font-mono text-sm uppercase"
              />
            </label>
            <CameraPhotoCapture
              label="Driving / Bike License Photo"
              value={licensePhotoUrl}
              onChange={setLicensePhotoUrl}
              required
              maxDimension={520}
              maxChars={54000}
            />
            <CameraPhotoCapture
              label="Bike RC Photo"
              value={rcPhotoUrl}
              onChange={setRcPhotoUrl}
              required
              maxDimension={520}
              maxChars={54000}
            />

            <div className="sm:col-span-2 border-t border-neutral-100 dark:border-white/10 pt-3">
              <p className="text-xs font-bold text-neutral-950 dark:text-zinc-100">3. Live Selfie Upload</p>
            </div>
            <div className="sm:col-span-2">
              <CameraPhotoCapture
                label="Rider Live Selfie"
                helperText="Take a clear front selfie so Admin can verify your identity instantly"
                value={profilePhotoUrl}
                onChange={setProfilePhotoUrl}
                facingMode="user"
                required
                maxDimension={420}
                maxChars={48000}
              />
            </div>
          </div>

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
              {submittingKyc ? 'Submitting KYC...' : 'Submit Rider KYC for Approval'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Instant full-screen notice if Admin removed/deleted the rider live
  if (removedByAdmin && !rider) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 dark:bg-[#0d1110] px-4 py-10 pt-safe pb-safe pl-safe pr-safe">
        <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-rose-200 dark:border-rose-800 bg-white/95 dark:bg-[#161b19] backdrop-blur-md p-6 sm:p-7 text-center shadow-xl space-y-4">
          <div className="flex justify-center">
            <DukanGoLogo size="sm" showWordmark wordmarkSuffix="Rider" />
          </div>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400">
            <Trash2 className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-zinc-100">
            Account Removed by Admin
          </h1>
          <p className="text-sm text-neutral-600 dark:text-zinc-400 leading-relaxed">
            Aapka DukanGo Rider account Admin ne remove / delete kar diya hai. Ab aap delivery requests accept nahi kar sakte. Zyada jaankari ke liye Admin support se sampark karein.
          </p>
          <div className="grid grid-cols-1 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                hadRiderRef.current = false;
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

  // Account Suspension / Block lock screen (auto-expires when Date.now() > blockedUntil)
  if (isPartnerBlocked(rider)) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 dark:bg-[#0d1110] pt-safe pb-safe">
        <AccountSuspendedScreen
          role="rider"
          uid={user.uid}
          partnerIdCode={getDisplayIdCode(rider.idCode, 'rider')}
          partnerName={rider.name}
          phone={kyc?.phone || user.phoneNumber || ''}
          accountStatus={getEffectiveAccountStatus(rider)}
          blockedUntil={rider.blockedUntil}
          blockedDays={rider.blockedDays}
          blockReason={rider.blockReason}
          onSignOut={() => void signOutUser()}
        />
      </div>
    );
  }

  // Pending / Blocked / Rejected screen (auto-flips live when Admin approves!)
  if (rider.approvalStatus !== 'APPROVED') {
    const isRejected = rider.approvalStatus === 'REJECTED';
    const isBlocked = rider.approvalStatus === 'BLOCKED';
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 dark:bg-[#0d1110] px-4 py-10 pt-safe pb-safe pl-safe pr-safe">
        <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-neutral-200 dark:border-white/10 bg-white/95 dark:bg-[#161b19] backdrop-blur-md p-6 sm:p-7 text-center shadow-xl space-y-4">
          <div className="flex justify-center">
            <DukanGoLogo size="sm" showWordmark wordmarkSuffix="Rider" />
          </div>
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
              isRejected || isBlocked
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400'
                : 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-400'
            }`}
          >
            {isRejected || isBlocked ? (
              <AlertTriangle className="h-8 w-8" />
            ) : (
              <Clock className="h-8 w-8" />
            )}
          </div>
          <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-zinc-100">
            {isRejected
              ? 'Changes Requested / KYC Rejected'
              : isBlocked
                ? 'Account Blocked by Admin'
                : 'Rider Verification Pending'}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-zinc-400">
            {isRejected
              ? 'Please review the Admin remarks below, re-upload corrected documents, and resubmit for approval.'
              : isBlocked
                ? 'Your delivery partner account is currently blocked. Please contact operations.'
                : 'Your KYC has been received. This screen unlocks automatically the instant Admin approves your account.'}
          </p>
          {isRejected && (rider.rejectionReason || (rider.flaggedFields && rider.flaggedFields.length > 0)) && (
            <div className="rounded-2xl border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/40 p-4 text-left space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Admin Remarks
              </p>
              <p className="text-xs sm:text-sm font-semibold text-rose-900 dark:text-rose-200 whitespace-pre-wrap">
                {rider.rejectionReason || 'Please update your flagged documents and resubmit.'}
              </p>
              {Array.isArray(rider.flaggedFields) && rider.flaggedFields.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {rider.flaggedFields.map((field) => (
                    <span
                      key={field}
                      className="rounded-md border border-amber-300 dark:border-amber-500/40 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200"
                    >
                      Fix: {field}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="rounded-2xl bg-neutral-50 dark:bg-[#0f1412] p-4 text-left text-xs text-neutral-800 dark:text-zinc-300 space-y-1.5 border border-neutral-100 dark:border-white/10">
            <p>
              <strong>Rider:</strong> {rider.name}
            </p>
            {(rider.city || rider.state) && (
              <p>
                <strong>Location:</strong> {[rider.city, rider.state].filter(Boolean).join(', ')}
              </p>
            )}
            <p>
              <strong>Vehicle:</strong> {rider.vehicle}
            </p>
            {kyc && (
              <>
                <p>
                  <strong>Phone:</strong> {kyc.phone}
                </p>
                <p>
                  <strong>License:</strong> <span className="font-mono">{kyc.licenseNumber}</span>
                </p>
              </>
            )}
          </div>
          {isRejected && (
            <button
              type="button"
              onClick={() => setEditingRejected(true)}
              className="min-h-[46px] w-full rounded-2xl bg-orange-600 text-sm font-bold text-white cursor-pointer hover:bg-orange-700"
            >
              Re-upload &amp; Resubmit for Approval
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="min-h-[42px] w-full rounded-xl border border-neutral-200 dark:border-white/15 text-xs font-bold text-neutral-700 dark:text-zinc-300 cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-white dark:bg-[#0d1110] text-neutral-950 dark:text-zinc-100">
      {/* Standalone Rider Header — ZERO links to Customer/Shopkeeper/Admin */}
      <header className="shrink-0 z-30 border-b border-neutral-200/80 dark:border-white/10 dg-header-edge pt-safe pl-safe pr-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <DukanGoLogo size="xs" showWordmark wordmarkSuffix="Rider" />
            <span className="hidden md:inline text-xs font-medium text-neutral-500 dark:text-zinc-400 truncate">
              · {rider.name}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMapPickerOpen(true)}
              aria-label="Pin My Location"
              title="Pin My Location on Map"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#161b19] text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
            </button>
            <LanguageSelector variant="compact" />
            <ThemeToggleButton />
            <PWAInstallButton compact />
            <button
              type="button"
              role="switch"
              aria-checked={rider.isOnline}
              disabled={zoneChecking}
              onClick={() => void handleToggleOnline()}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-bold whitespace-nowrap active:scale-[0.97] transition cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
                rider.isOnline && !rider.outOfZone
                  ? 'bg-emerald-700 text-white shadow-sm hover:bg-emerald-800'
                  : rider.isOnline && rider.outOfZone
                    ? 'bg-amber-600 text-white shadow-sm hover:bg-amber-700'
                    : 'bg-neutral-200 dark:bg-zinc-800 text-neutral-700 dark:text-zinc-300 hover:bg-neutral-300 dark:hover:bg-zinc-700'
              }`}
            >
              {zoneChecking ? (
                <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
              ) : rider.isOnline && !rider.outOfZone ? (
                <span className="relative flex h-2 w-2">
                  <span className="dg-pulse-ring h-2 w-2 rounded-full bg-emerald-300" />
                </span>
              ) : rider.isOnline && rider.outOfZone ? (
                <AlertTriangle className="h-3.5 w-3.5" />
              ) : (
                <Power className="h-3.5 w-3.5" />
              )}
              <span>
                {zoneChecking
                  ? 'Checking...'
                  : rider.isOnline && rider.outOfZone
                    ? 'Out of Zone'
                    : rider.isOnline
                      ? t('common.online')
                      : t('common.offline')}
              </span>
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
                {
                  id: 'requests',
                  label:
                    rankedRequests.length > 0 ? `${t('nav.requests')} (${rankedRequests.length})` : t('nav.requests'),
                },
                {
                  id: 'active',
                  label: activeTrips.length > 0 ? `${t('nav.activeTrip')} (${activeTrips.length})` : t('nav.activeTrip'),
                },
                { id: 'earnings', label: t('nav.earnings') },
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
          <span className="font-mono text-xs text-neutral-600 dark:text-zinc-400">
            ₹{rateCard.riderTier1Pay} (0–{rateCard.deliveryTier1MaxKm} km) · ₹{rateCard.riderTier2Pay} (–{rateCard.deliveryTier2MaxKm} km) · +₹{rateCard.riderExtraPerKm}/km
            {rateCard.rainSurgeEnabled ? ` · +₹${rateCard.rainSurgeAmount} Rain` : ''}
          </span>
        </div>

        {/* Return alert banner */}
        {returningAlertCount > 0 && tab !== 'active' && (
          <button
            type="button"
            onClick={() => setTab('active')}
            className="mb-5 flex w-full items-center justify-between gap-3 rounded-2xl bg-rose-700 px-4 py-3.5 text-left text-white cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span className="text-sm font-bold">
                ORDER CANCELLED BY CUSTOMER — RETURN TO SHOP
              </span>
            </div>
            <span className="text-xs font-bold underline whitespace-nowrap">Open Trip</span>
          </button>
        )}

        {/* Out-of-Zone Warning Banner (never interrupts active trip view) */}
        {isOutOfZoneActive && tab !== 'active' && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-2xl border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/50 px-4 py-3.5 text-amber-950 dark:text-amber-100"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-extrabold">Out of Delivery Zone</p>
              <p className="text-xs font-semibold leading-relaxed text-amber-900 dark:text-amber-200">
                {RIDER_OUT_OF_ZONE_MESSAGE}
              </p>
            </div>
          </div>
        )}

        {/* REQUESTS */}
        {tab === 'requests' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-zinc-100">
              {t('rider.nearbyRequests')}
            </h1>

            {pocketSnapshot.shouldAutoOffline && (
              <button
                type="button"
                onClick={() => setTab('earnings')}
                className="flex w-full items-start gap-3 rounded-2xl border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/40 p-4 text-left text-rose-950 dark:text-rose-200 cursor-pointer"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold">Auto-Offline: Deposit COD Cash Required</p>
                  <p className="text-xs text-rose-800 dark:text-rose-300">
                    Available Cash Limit: {formatINR(pocketSnapshot.availableCashLimit)}. Tap to open Pocket &amp; submit UPI deposit.
                  </p>
                </div>
              </button>
            )}

            {!rider.isOnline ? (
              <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#161b19] py-14 text-center px-4">
                <Bike className="mx-auto h-8 w-8 text-neutral-400 dark:text-zinc-500" />
                <p className="mt-3 text-base font-bold text-neutral-900 dark:text-zinc-100">You are currently offline</p>
                <p className="mt-1 text-sm text-neutral-600 dark:text-zinc-400">
                  Go online to receive pickup requests near {rider.area || rider.city || 'you'}.
                </p>
                <button
                  type="button"
                  disabled={zoneChecking}
                  onClick={() => void handleToggleOnline()}
                  className="mt-5 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 text-sm font-bold text-white cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                >
                  {zoneChecking && (
                    <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  )}
                  <span>{zoneChecking ? 'Checking zone...' : t('rider.goOnline')}</span>
                </button>
              </div>
            ) : rider.outOfZone ? (
              <div className="rounded-3xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 py-14 text-center px-4">
                <AlertTriangle className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
                <p className="mt-3 text-base font-bold text-amber-950 dark:text-amber-100">
                  Incoming orders paused
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-sm font-medium text-amber-900 dark:text-amber-200">
                  Return inside your assigned delivery zone ({rider.city || rider.area || 'service zone'}) to resume alerts automatically.
                </p>
              </div>
            ) : requestsLoading && availableOrders.length === 0 ? (
              <OrderCardSkeletonList count={4} />
            ) : rankedRequests.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#161b19] py-14 text-center px-4">
                <p className="text-base font-bold text-neutral-900 dark:text-zinc-100">No ready requests right now</p>
                <p className="mt-1 text-sm text-neutral-600 dark:text-zinc-400">
                  Orders appear automatically once a shopkeeper accepts and sets prep time.
                </p>
                {activeTrips.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('active')}
                    className="mt-5 min-h-[44px] rounded-xl bg-orange-600 px-5 text-sm font-semibold text-white cursor-pointer"
                  >
                    Go to Active Trip
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {requestBatches.map((batch) => {
                  const lead = batch.items[0];
                  const {
                    order,
                    myDistanceKm,
                    pickupInfo,
                    rainSurge,
                    estimatedEarning,
                    isCod,
                    codBlocked,
                    isNearestMatch,
                  } = lead;
                  const outOfRange = batch.items.some((b) => !b.pickupInfo.isWithinAssignLimit);
                  const anyCodBlocked = batch.items.some((b) => b.codBlocked);
                  const anyBusy = batch.items.some((b) => Boolean(busyOrders[b.order.id]));
                  const acceptDisabled = anyBusy || outOfRange || anyCodBlocked;
                  const acceptLabel = anyBusy
                    ? 'Accepting...'
                    : outOfRange
                      ? `Too Far (>${pickupInfo.maxAssignKm} km)`
                      : anyCodBlocked
                        ? pocketSnapshot.tier.prepaidOnly
                          ? 'Prepaid Only Tier'
                          : `Low Cash Limit (${formatINR(pocketSnapshot.availableCashLimit)})`
                        : batch.isMultiOrder
                          ? `Accept Batch (${batch.items.length} Pickups)`
                          : t('rider.acceptTrip');

                  const totalCodCollect = batch.items
                    .filter((b) => b.isCod)
                    .reduce((s, b) => s + b.order.totalAmount, 0);

                  return (
                    <article
                      key={batch.batchKey}
                      className={`rounded-3xl border-2 bg-white dark:bg-[#161b19] p-5 space-y-4 ${
                        batch.isMultiOrder
                          ? 'border-cyan-600 dark:border-cyan-400/80 shadow-[0_0_0_1px_rgba(8,145,178,0.12)]'
                          : batch.hasSameRoute
                            ? 'border-emerald-600 dark:border-emerald-500/80'
                            : 'border-neutral-950 dark:border-white/25'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {totalCodCollect > 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white">
                            <IndianRupee className="h-3.5 w-3.5 shrink-0" />
                            COD — Collect {formatINR(totalCodCollect)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            PREPAID — Do Not Collect Money
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {batch.isMultiOrder && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                              Multi-Order ({batch.items.length} Pickups)
                            </span>
                          )}
                          {batch.hasSameRoute && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300">
                              {batch.sameRouteLabel || 'Same Route'}
                            </span>
                          )}
                          {batch.items.some((b) => b.order.readyForPickup) && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white animate-pulse">
                              <CheckCircle2 className="h-3 w-3" /> Ready for Pickup
                            </span>
                          )}
                          <span className="text-xs font-bold text-orange-700 dark:text-orange-400 whitespace-nowrap">
                            {isNearestMatch ? 'Nearest Rider Match' : 'Available Request'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-xs text-neutral-500 dark:text-zinc-400">
                            {batch.items.map((b) => b.order.orderNumber).join(' + ')} · {myDistanceKm} km from you
                          </p>
                          <h2 className="mt-0.5 text-lg font-extrabold text-neutral-950 dark:text-zinc-100">
                            {batch.isMultiOrder
                              ? batch.items.map((b) => b.order.shopName).join(' → ')
                              : order.shopName}
                          </h2>
                          <p className="text-xs text-neutral-600 dark:text-zinc-400">
                            {batch.isMultiOrder
                              ? `${batch.items.length} nearby pickups · Drop: ${order.customerName}`
                              : `Pickup: ${order.shopAddress} · ${order.distanceKm} km drop`}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                            {pickupInfo.pickupBonus > 0 && (
                              <span className="rounded-md bg-orange-50 dark:bg-orange-950/60 px-2 py-0.5 text-orange-800 dark:text-orange-300">
                                +{formatINR(pickupInfo.pickupBonus)} pickup bonus
                              </span>
                            )}
                            {rainSurge > 0 && (
                              <span className="rounded-md bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 text-sky-800 dark:text-sky-300">
                                +{formatINR(rainSurge)} rain surge
                              </span>
                            )}
                            {isCod && (
                              <span className="rounded-md bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-amber-900 dark:text-amber-300">
                                Item bill: {formatINR(batch.items.reduce((s, b) => s + b.order.subtotal, 0))}
                              </span>
                            )}
                            {order.deliveryInstruction && (
                              <span className="rounded-md border border-sky-200 bg-sky-50 dark:border-sky-700/60 dark:bg-sky-950/60 px-2 py-0.5 text-sky-800 dark:text-sky-300">
                                Note: {order.deliveryInstruction}
                              </span>
                            )}
                          </div>
                          {order.prepTimeMinutes && (
                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-neutral-900 dark:text-zinc-200">
                              <Clock className="h-3.5 w-3.5 text-orange-600" />
                              Ready in ~{order.prepTimeMinutes} min
                            </p>
                          )}
                        </div>
                        <div className="rounded-2xl bg-neutral-100 dark:bg-white/10 px-3.5 py-2 text-right shrink-0">
                          <p className="text-[11px] font-semibold text-neutral-600 dark:text-zinc-400">
                            {batch.isMultiOrder ? 'Batch Earning' : 'Trip Earning'}
                          </p>
                          <p className="font-mono text-xl font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums">
                            {formatINR(batch.isMultiOrder ? batch.totalEarning : estimatedEarning)}
                          </p>
                        </div>
                      </div>

                      {/* Step-by-step route strip for Multi-Order / Same-Route requests */}
                      {(batch.isMultiOrder || batch.hasSameRoute) && (
                        <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 dark:border-cyan-700/50 dark:bg-cyan-950/30 p-3 text-xs text-cyan-950 dark:text-cyan-200">
                          <p className="font-bold uppercase tracking-wider text-[10px] text-cyan-700 dark:text-cyan-300">
                            Step-by-Step Route Stops
                          </p>
                          <p className="mt-1 font-semibold leading-relaxed">
                            {batch.items
                              .map((b, i) => `Pickup ${i + 1}: ${b.order.shopName}`)
                              .join(' → ')}{' '}
                            → Drop: {order.customerName}
                            {batch.hasSameRoute ? ' (Same Colony Route)' : ''}
                          </p>
                        </div>
                      )}

                      <div className="rounded-2xl bg-neutral-50 dark:bg-[#0f1412] p-3.5 text-sm">
                        <div className="flex items-start gap-2">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          <div>
                            <p className="text-xs font-semibold text-neutral-500 dark:text-zinc-400">Drop Location</p>
                            <p className="text-sm font-medium text-neutral-950 dark:text-zinc-100">
                              {order.deliveryAddress}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <a
                          href={buildGoogleMapsDirectionsUrl(order.shopLat, order.shopLng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-transparent text-sm font-semibold text-neutral-900 dark:text-zinc-100 hover:bg-neutral-50 dark:hover:bg-white/5"
                        >
                          <span>Route to Shop {batch.isMultiOrder ? '1' : ''}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          disabled={acceptDisabled}
                          onClick={() =>
                            batch.isMultiOrder
                              ? void handleAcceptBatch(batch.items.map((b) => b.order))
                              : void handleAcceptRequest(order)
                          }
                          className="min-h-[46px] rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-3 text-sm font-bold text-white shadow-sm hover:brightness-105 active:scale-[0.97] disabled:bg-none disabled:bg-neutral-300 dark:disabled:bg-neutral-700 disabled:text-neutral-700 dark:disabled:text-neutral-300 disabled:cursor-not-allowed transition cursor-pointer"
                        >
                          {acceptLabel}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ACTIVE TRIP — Strictly NO Cancel Button for Rider */}
        {tab === 'active' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-zinc-100">
              Active Delivery Trip
            </h1>

            {activeTrips.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#161b19] py-14 text-center">
                <p className="text-base font-bold text-neutral-900 dark:text-zinc-100">No active trip in progress</p>
                <button
                  type="button"
                  onClick={() => setTab('requests')}
                  className="mt-4 min-h-[44px] rounded-xl bg-neutral-950 dark:bg-orange-600 px-5 text-sm font-semibold text-white cursor-pointer"
                >
                  Check Delivery Requests
                </button>
              </div>
            ) : (
              activeTrips.map((order) => {
                const isReturning = order.status === 'RETURNING_TO_SHOP';
                const error = otpError[order.id];
                const isWatchingGps = gpsOrderId === order.id;

                return (
                  <div
                    key={order.id}
                    className={`grid grid-cols-1 gap-6 rounded-3xl border bg-white dark:bg-[#161b19] p-5 sm:p-6 lg:grid-cols-12 ${
                      isReturning ? 'border-rose-400 dark:border-rose-700' : 'border-neutral-200 dark:border-white/10'
                    }`}
                  >
                    {isReturning && (
                      <div className="lg:col-span-12 rounded-2xl bg-rose-700 p-4 text-white">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                            <div>
                              <p className="text-sm font-extrabold tracking-wide">
                                ORDER CANCELLED BY CUSTOMER — RETURN TO SHOP
                              </p>
                              <p className="mt-0.5 text-xs text-rose-100">
                                Do not deliver to customer. Return package to {order.shopName} and verify the 4-digit Return OTP.
                                {order.earningsBreakdown && (
                                  <strong className="ml-1 text-white">
                                    Return Pay: +{formatINR(order.earningsBreakdown.returnPay)} (
                                    {order.earningsBreakdown.returnDistanceKm} km)
                                  </strong>
                                )}
                              </p>
                            </div>
                          </div>
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              order.shopLat,
                              order.shopLng,
                              order.riderLat,
                              order.riderLng
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-rose-800 whitespace-nowrap shrink-0"
                          >
                            <span>Navigate Back to Shop</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="space-y-4 lg:col-span-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {order.paymentMode === 'COD' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white">
                            <IndianRupee className="h-3.5 w-3.5 shrink-0" />
                            COD — Collect {formatINR(order.totalAmount)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            PREPAID — Do Not Collect Money
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          {activeBatchInfoByOrderId.get(order.id) && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                              Multi-Order ({activeBatchInfoByOrderId.get(order.id)!.total} Pickups) · Stop {activeBatchInfoByOrderId.get(order.id)!.index}
                            </span>
                          )}
                          {order.readyForPickup && !order.pickupVerified && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white animate-pulse">
                              <CheckCircle2 className="h-3 w-3" /> Ready for Pickup
                            </span>
                          )}
                          <span className="font-mono text-xs font-bold text-neutral-950 dark:text-zinc-100 tabular-nums">
                            Est. Earn {formatINR(order.riderEarningAmount ?? order.riderEarning)}
                          </span>
                        </div>
                      </div>

                      {activeBatchInfoByOrderId.get(order.id) && (
                        <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 dark:border-cyan-700/50 dark:bg-cyan-950/30 px-3 py-2 text-xs text-cyan-950 dark:text-cyan-200">
                          <span className="font-bold">Batch Route: </span>
                          {activeBatchInfoByOrderId
                            .get(order.id)!
                            .siblings.map((s, i) => `Pickup ${i + 1}: ${s.shopName}${s.pickupVerified ? ' ✓' : ''}`)
                            .join(' → ')}{' '}
                          → Drop: {order.customerName}
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs font-semibold text-neutral-500 dark:text-zinc-400">
                            {order.orderNumber}
                            {order.prepTimeMinutes ? ` · Ready in ${order.prepTimeMinutes} min` : ''}
                          </p>
                          <h2 className="mt-0.5 text-xl font-extrabold text-neutral-950 dark:text-zinc-100">
                            {isReturning || !order.pickupVerified ? order.shopName : order.customerName}
                          </h2>
                          <p className="text-xs text-neutral-600 dark:text-zinc-400">
                            {isReturning || !order.pickupVerified
                              ? order.shopAddress
                              : order.deliveryAddress}
                          </p>
                          {order.deliveryInstruction && (
                            <span className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-extrabold text-sky-900 dark:border-sky-600/60 dark:bg-sky-950/60 dark:text-sky-200">
                              Instruction: {order.deliveryInstruction}
                            </span>
                          )}
                          {(isReturning || !order.pickupVerified) && (
                            <div className="mt-2">
                              <button
                                type="button"
                                disabled={loadingShopPhotosId === order.id}
                                onClick={() => void handleViewShopPhotos(order)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-950/50 px-3 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
                              >
                                <Images className="h-3.5 w-3.5" />
                                <span>
                                  {loadingShopPhotosId === order.id ? 'Loading Photos...' : 'View Shop Photos'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                        {ACTIVE_RIDER_CALL_STATUSES.has(order.status) && (
                          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                            {order.customerPhone && (
                              <a
                                href={`tel:${order.customerPhone}`}
                                aria-label="Call Customer"
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 transition"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                <span>Call Customer</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setHelpOrder(order);
                                setHelpOpen(true);
                              }}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 px-3 text-xs font-bold text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition cursor-pointer"
                            >
                              <LifeBuoy className="h-3.5 w-3.5" />
                              <span>Report / Support</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <Suspense fallback={<Skeleton className="h-44 w-full rounded-2xl" />}>
                        <LiveRouteMap order={order} compact />
                      </Suspense>

                      <div className="grid grid-cols-2 gap-2.5">
                        <a
                          href={buildGoogleMapsDirectionsUrl(order.shopLat, order.shopLng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-white/5 text-xs font-semibold text-neutral-900 dark:text-zinc-100"
                        >
                          <span>{isReturning ? 'Back to Shop' : 'Navigate to Shop'}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        {!isReturning ? (
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              order.customerLat,
                              order.customerLng,
                              order.riderLat,
                              order.riderLng
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-white/5 text-xs font-semibold text-neutral-900 dark:text-zinc-100"
                          >
                            <span>Navigate to Drop</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleStepRouteProgress(order)}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-xs font-bold text-rose-800 dark:text-rose-300 cursor-pointer"
                          >
                            Update Return GPS
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4 lg:col-span-6">
                      {isReturning ? (
                        <div className="rounded-2xl border-2 border-rose-700 bg-rose-50/50 dark:bg-rose-950/30 p-5 space-y-4">
                          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300">
                            <RotateCcw className="h-5 w-5" />
                            <h3 className="text-base font-bold">Confirm Return to Shop</h3>
                          </div>
                          <p className="text-sm text-neutral-700 dark:text-zinc-300">
                            Hand the cancelled package back to <strong>{order.shopName}</strong> and enter the 4-digit Return OTP shown on the shopkeeper&apos;s screen.
                          </p>
                          <div className="rounded-xl bg-white dark:bg-[#0f1412] p-3.5 text-xs space-y-1.5 border border-rose-200 dark:border-rose-800/70">
                            <div className="flex justify-between">
                              <span className="text-neutral-600 dark:text-zinc-400">Base Pay + Distance</span>
                              <span className="font-mono font-bold tabular-nums text-neutral-950 dark:text-zinc-100">
                                {formatINR(
                                  (order.earningsBreakdown?.basePay || rateCard.BASE_PAY) +
                                    (order.earningsBreakdown?.distancePay || 0)
                                )}
                              </span>
                            </div>
                            <div className="flex justify-between text-rose-800 dark:text-rose-300">
                              <span>
                                Return Pay ({order.earningsBreakdown?.returnDistanceKm || 0} km × ₹
                                {rateCard.RETURN_PER_KM_RATE})
                              </span>
                              <span className="font-mono font-bold tabular-nums">
                                +{formatINR(order.earningsBreakdown?.returnPay || 0)}
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-neutral-200 dark:border-white/10 pt-1.5 font-bold text-neutral-950 dark:text-zinc-100">
                              <span>Estimated Total</span>
                              <span className="font-mono tabular-nums">
                                {formatINR(order.riderEarning)}
                              </span>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              placeholder="Return OTP"
                              value={returnOtpInput[order.id] || ''}
                              onChange={(e) =>
                                setReturnOtpInput((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value.replace(/\D/g, ''),
                                }))
                              }
                              className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#0f1412] px-3 font-mono text-base sm:text-lg font-bold tracking-[0.2em] text-neutral-950 dark:text-zinc-100 focus:border-rose-700 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleReturnVerify(order)}
                              className="min-h-[48px] shrink-0 rounded-xl bg-rose-700 px-3.5 sm:px-5 text-xs sm:text-sm font-bold text-white active:scale-[0.97] transition cursor-pointer whitespace-nowrap"
                            >
                              Confirm Return
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Step 1: Pickup OTP */}
                          <div
                            className={`rounded-2xl border p-4 ${
                              order.pickupVerified
                                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40'
                                : 'border-neutral-950 dark:border-white/25 bg-white dark:bg-[#0f1412]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <KeyRound
                                  className={`h-4 w-4 ${
                                    order.pickupVerified ? 'text-emerald-700 dark:text-emerald-400' : 'text-orange-600'
                                  }`}
                                />
                                <h3 className="text-sm font-bold text-neutral-950 dark:text-zinc-100">
                                  {t('rider.verifyPickupOtp')}
                                </h3>
                              </div>
                              {order.pickupVerified && (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                                  <CheckCircle2 className="h-4 w-4" /> Picked Up
                                </span>
                              )}
                            </div>

                            {!order.pickupVerified && (
                              <div className="mt-3 space-y-2.5">
                                <p className="text-xs text-neutral-600 dark:text-zinc-400">
                                  Ask <strong>{order.shopName}</strong> for the 4-digit Pickup OTP when collecting the order.
                                </p>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={4}
                                    placeholder="4-digit OTP"
                                    value={pickupOtpInput[order.id] || ''}
                                    onChange={(e) =>
                                      setPickupOtpInput((prev) => ({
                                        ...prev,
                                        [order.id]: e.target.value.replace(/\D/g, ''),
                                      }))
                                    }
                                    className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-950 dark:text-zinc-100 px-3 font-mono text-base sm:text-lg font-bold tracking-[0.2em]"
                                  />
                                  <button
                                    type="button"
                                    disabled={Boolean(busyOrders[order.id])}
                                    onClick={() => void handlePickupVerify(order)}
                                    className="min-h-[46px] shrink-0 rounded-xl bg-neutral-950 dark:bg-orange-600 px-3.5 sm:px-5 text-xs sm:text-sm font-bold text-white active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                                  >
                                    {busyOrders[order.id] === 'pickup' ? 'Verifying...' : 'Verify'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Step 2: Live GPS Sharing */}
                          <div
                            className={`rounded-2xl border p-4 ${
                              order.pickupVerified
                                ? 'border-neutral-200 dark:border-white/10 bg-white dark:bg-[#0f1412]'
                                : 'border-neutral-100 dark:border-white/5 bg-neutral-50 dark:bg-[#0f1412]/60 opacity-60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <Navigation
                                  className={`h-4 w-4 shrink-0 ${
                                    isWatchingGps ? 'text-orange-600' : 'text-neutral-500 dark:text-zinc-400'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <h3 className="text-sm font-bold text-neutral-950 dark:text-zinc-100">
                                    Step 2: Live GPS Sharing
                                  </h3>
                                  <p className="font-mono text-[11px] text-neutral-600 dark:text-zinc-400 tabular-nums truncate">
                                    {formatCoords(order.riderLat, order.riderLng)} ·{' '}
                                    {order.routeProgress}%
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={!order.pickupVerified}
                                  onClick={() => void handleStepRouteProgress(order)}
                                  className="min-h-[36px] rounded-xl border border-neutral-300 dark:border-white/15 px-3 text-xs font-bold text-neutral-800 dark:text-zinc-200 cursor-pointer disabled:cursor-not-allowed"
                                >
                                  Step +20%
                                </button>
                                <button
                                  type="button"
                                  disabled={!order.pickupVerified}
                                  onClick={() =>
                                    setGpsOrderId((prev) => (prev === order.id ? null : order.id))
                                  }
                                  className={`min-h-[36px] rounded-xl px-3 text-xs font-bold cursor-pointer disabled:cursor-not-allowed ${
                                    isWatchingGps
                                      ? 'bg-orange-600 text-white'
                                      : 'bg-neutral-950 dark:bg-zinc-700 text-white'
                                  }`}
                                >
                                  {isWatchingGps ? 'GPS Live' : 'Share GPS'}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Step 3: Delivery OTP */}
                          <div
                            className={`rounded-2xl border p-4 ${
                              order.pickupVerified
                                ? 'border-neutral-950 dark:border-white/25 bg-white dark:bg-[#0f1412]'
                                : 'border-neutral-100 dark:border-white/5 bg-neutral-50 dark:bg-[#0f1412]/60 opacity-60'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                              <h3 className="text-sm font-bold text-neutral-950 dark:text-zinc-100">
                                {t('rider.verifyDeliveryOtp')}
                              </h3>
                            </div>
                            {order.pickupVerified && (
                              <div className="mt-3 space-y-2.5">
                                <p className="text-xs text-neutral-600 dark:text-zinc-400">
                                  {order.paymentMode === 'COD' ? (
                                    <>
                                      Collect <strong>{formatINR(order.totalAmount)}</strong> cash from{' '}
                                      <strong>{order.customerName}</strong> (item bill {formatINR(order.subtotal)} deducted from Pocket) and enter the 4-digit Delivery OTP.
                                    </>
                                  ) : (
                                    <>
                                      Hand over the prepaid package and enter the 4-digit Delivery OTP from{' '}
                                      <strong>{order.customerName}</strong>.
                                    </>
                                  )}
                                </p>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={4}
                                    placeholder="4-digit OTP"
                                    value={deliveryOtpInput[order.id] || ''}
                                    onChange={(e) =>
                                      setDeliveryOtpInput((prev) => ({
                                        ...prev,
                                        [order.id]: e.target.value.replace(/\D/g, ''),
                                      }))
                                    }
                                    className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-950 dark:text-zinc-100 px-3 font-mono text-base sm:text-lg font-bold tracking-[0.2em]"
                                  />
                                  <button
                                    type="button"
                                    disabled={Boolean(busyOrders[order.id])}
                                    onClick={() => void handleDeliveryVerify(order)}
                                    className="min-h-[46px] shrink-0 rounded-xl bg-emerald-700 px-3.5 sm:px-5 text-xs sm:text-sm font-bold text-white active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                                  >
                                    {busyOrders[order.id] === 'delivery' ? 'Completing...' : 'Complete'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </>
                      )}

                      <p className="text-xs text-neutral-500 dark:text-zinc-400">
                        Only the customer can cancel an order. Riders cannot cancel after accepting a delivery.
                      </p>

                      {error && (
                        <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                          {error}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* POCKET & DAILY EARNINGS */}
        {tab === 'earnings' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-zinc-100">
                {t('nav.pocket')} &amp; {t('nav.earnings')}
              </h1>
              <p className="font-mono text-xs text-neutral-500 dark:text-zinc-400">
                ₹{rateCard.riderTier1Pay} (0–{rateCard.deliveryTier1MaxKm} km) · ₹{rateCard.riderTier2Pay} (–{rateCard.deliveryTier2MaxKm} km) · +₹{rateCard.riderExtraPerKm}/km · +₹{rateCard.pickupBonusPerKm}/km pickup
              </p>
            </div>

            <RiderPocketTab rider={rider} />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-3xl bg-neutral-950 dark:bg-[#0a0d0c] dark:border dark:border-white/10 p-6 text-white">
                <p className="text-xs font-medium text-neutral-400">{t('rider.totalEarnings')}</p>
                <p className="mt-2 font-mono text-4xl font-extrabold tabular-nums">
                  {formatINR(totalTripEarnings)}
                </p>
                <p className="mt-1.5 text-xs text-neutral-300">
                  Includes delivery, pickup bonus, rain surge &amp; return payouts
                </p>
              </div>
              <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-6">
                <p className="text-xs font-medium text-neutral-500 dark:text-zinc-400">Completed Trips</p>
                <p className="mt-2 font-mono text-4xl font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums">
                  {completedTrips.length}
                </p>
                <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                  All trips verified with OTP
                </p>
              </div>
            </div>

            <section className="overflow-hidden rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19]">
              <div className="border-b border-neutral-100 dark:border-white/10 px-5 py-4">
                <h2 className="text-base font-bold text-neutral-950 dark:text-zinc-100">
                  Completed Deliveries &amp; Returns
                </h2>
              </div>
              {completedTrips.length === 0 ? (
                <p className="p-8 text-center text-sm text-neutral-500 dark:text-zinc-400">No completed trips yet.</p>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-white/10">
                  {completedTrips.map((order) => {
                    const isReturn = order.status === 'RETURNED_TO_SHOP';
                    const b = order.earningsBreakdown;
                    const tripEarn = order.riderEarningAmount ?? order.riderEarning;
                    const isCod = order.paymentMode === 'COD';
                    return (
                      <div
                        key={order.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-neutral-950 dark:text-zinc-100">
                            {order.orderNumber} · {order.shopName}
                            {isReturn && (
                              <span className="ml-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                                (Returned to Shop)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-neutral-600 dark:text-zinc-400">
                            {b
                              ? `${b.totalDistanceKm} km · ${b.durationMinutes} min`
                              : `${order.distanceKm} km`}{' '}
                            · {formatTime(order.completedAt || order.updatedAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            +{formatINR(tripEarn)} earned
                          </p>
                          {isCod ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:text-amber-300">
                              COD · -{formatINR(order.subtotal)} item bill
                            </span>
                          ) : (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                              PREPAID — Do Not Collect Money
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* PROFILE & KYC */}
        {tab === 'profile' && (
          <div className="dg-fade-up mx-auto max-w-xl rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {sanitizeUrl(rider.photoUrl || user.photoURL) ? (
                  <img
                    src={sanitizeUrl(rider.photoUrl || user.photoURL)}
                    alt={rider.name}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover border border-neutral-200 dark:border-white/10"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                    <Bike className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-extrabold text-neutral-950 dark:text-zinc-100 truncate">{rider.name}</h1>
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Approved Delivery Partner
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-950/50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-900 dark:text-emerald-300">
                    {getDisplayIdCode(rider.idCode, 'rider')}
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
              onClick={() => setShowIdCard(true)}
              className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#047857] to-[#059669] px-4 text-sm font-extrabold text-white shadow-sm hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
            >
              <IdCard className="h-4.5 w-4.5" />
              <span>ID Card</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHelpOrder(null);
                setHelpOpen(true);
              }}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-orange-300 dark:border-[#ff5a36]/40 bg-orange-50 dark:bg-[#ff5a36]/10 px-4 text-xs font-extrabold text-orange-900 dark:text-[#ff7a5c] hover:bg-orange-100 transition cursor-pointer"
            >
              <LifeBuoy className="h-4 w-4" />
              <span>Help &amp; Support Chat</span>
            </button>
            <RefundRequestSection
              userId={user.uid}
              userName={rider.name || user.displayName || 'Rider'}
              phone={kyc?.phone || user.phoneNumber || ''}
              role="rider"
            />
            <LanguageSelector variant="card" />
            <div className="divide-y divide-neutral-100 dark:divide-white/10 text-sm">
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Vehicle</span>
                <span className="font-semibold text-right">{rider.vehicle}</span>
              </div>
              {(rider.city || rider.state) && (
                <div className="py-2.5 flex justify-between gap-3">
                  <span className="text-neutral-500 dark:text-zinc-400 shrink-0">City / State</span>
                  <span className="font-semibold text-right">
                    {[rider.city, rider.state].filter(Boolean).join(', ')}
                  </span>
                </div>
              )}
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Area</span>
                <span className="font-semibold text-right">{rider.area}</span>
              </div>
              {kyc && (
                <>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Phone</span>
                    <span className="font-mono font-semibold">{kyc.phone}</span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="text-neutral-500 dark:text-zinc-400 shrink-0">Driving License</span>
                    <span className="font-mono font-semibold text-right">{kyc.licenseNumber}</span>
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
                      {(kyc.licensePhotoUrl || kyc.idCardUrl) && (
                        <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">License ✓</span>
                      )}
                      {kyc.rcPhotoUrl && (
                        <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">Bike RC ✓</span>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {tripSummaryOrder && (
          <TripSummaryModal
            order={tripSummaryOrder}
            rateCard={rateCard}
            onReadyForNext={() => {
              setTripSummaryOrder(null);
              setTab('requests');
            }}
          />
        )}
        </div>
      </main>

      <nav
        aria-label="Rider Navigation"
        className="fixed left-3 right-3 bottom-0 z-50 mb-[max(12px,env(safe-area-inset-bottom))] grid grid-cols-4 items-center rounded-2xl border border-neutral-200/80 dark:border-white/10 dg-glass-strong py-1 shadow-[0_8px_30px_rgba(10,10,10,0.12)] lg:hidden"
      >
        {(
          [
            { id: 'requests', label: t('nav.requests'), icon: ListChecks, badge: rankedRequests.length },
            { id: 'active', label: t('nav.active'), icon: Bike, badge: activeTrips.length },
            { id: 'earnings', label: t('nav.pocket'), icon: IndianRupee, badge: 0 },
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
        initialLat={rider?.lat}
        initialLng={rider?.lng}
        initialAddress={area || rider?.area || ''}
        title="Pin Your Current Location"
        subtitle="Helps assign nearby orders and starts live tracking accurately."
        onConfirm={(loc) => {
          const nextLat = Number(loc.lat.toFixed(6));
          const nextLng = Number(loc.lng.toFixed(6));
          lastObservedCoordsRef.current = { lat: nextLat, lng: nextLng };
          if (rider) {
            const hasActive = activeTrips.length > 0;
            const zoneRes = evaluateRiderZoneStatus({
              rider,
              serviceCities,
              lat: nextLat,
              lng: nextLng,
              pincode: loc.pincode || rider.pincode,
            });
            if (!zoneRes.inZone && !zoneRes.needsPincode) {
              if (hasActive) {
                deferredOutOfZoneRef.current = true;
                void updateRiderCoords(rider.uid, nextLat, nextLng)
                  .then(() => notify('Rider location updated on map!', 'success'))
                  .catch(() => notify('Could not update location', 'error'));
              } else {
                setOutOfZoneBanner(RIDER_OUT_OF_ZONE_MESSAGE);
                void updateRiderZoneStatus(rider.uid, {
                  outOfZone: true,
                  lat: nextLat,
                  lng: nextLng,
                }).then(() => notify(RIDER_OUT_OF_ZONE_MESSAGE, 'error'));
              }
            } else {
              deferredOutOfZoneRef.current = false;
              setOutOfZoneBanner(null);
              void updateRiderZoneStatus(rider.uid, {
                outOfZone: false,
                lat: nextLat,
                lng: nextLng,
              }).then(() => notify('Rider location updated on map!', 'success'));
            }
          }
          if (loc.state) setFormState(loc.state);
          if (loc.city) setFormCity(loc.city);
          setMapPickerOpen(false);
        }}
        onClose={() => setMapPickerOpen(false)}
      />

      {showIdCard && (
        <Suspense fallback={null}>
          <DigitalIdCardModal
            open={showIdCard}
            target={
              rider
                ? {
                    kind: 'rider',
                    rider,
                    kyc,
                    fallbackPhotoUrl: user.photoURL,
                    isDeliveringActiveOrder: activeTrips.length > 0,
                  }
                : null
            }
            onClose={() => setShowIdCard(false)}
          />
        </Suspense>
      )}

      <HelpChatbotPanel
        open={helpOpen}
        onClose={() => {
          setHelpOpen(false);
          setHelpOrder(null);
        }}
        userId={rider?.uid || user.uid}
        userName={rider?.name || user.displayName || 'Rider'}
        userPhone={kyc?.phone || user.phoneNumber || ''}
        role="rider"
        initialOrder={helpOrder}
      />

      <ShopPhotosGalleryModal
        open={Boolean(galleryShop)}
        shopName={galleryShop?.shopName || ''}
        photos={galleryShop?.photos || []}
        onClose={() => setGalleryShop(null)}
      />
    </div>
  );
};
