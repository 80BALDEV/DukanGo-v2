import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  IndianRupee,
  KeyRound,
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
  getRiderKyc,
  pushOrderLiveLocation,
  submitRiderRegistration,
  subscribeAvailableOrdersForRider,
  subscribeMyRider,
  subscribeMyRiderOrders,
  subscribeRateCard,
  updateRiderCoords,
  updateRiderOnlineStatus,
  verifyDeliveryOtp,
  verifyPickupOtp,
  verifyReturnOtp,
} from '../firebase/firestoreService';
import { RateCardConfig } from '../types/domain';
import { OrderDoc, RiderDoc, RiderKycDoc } from '../types/firebase';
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
import { LiveRouteMap } from '../components/LiveRouteMap';
import { ThemeToggleButton } from '../context/ThemeContext';
import { DukanGoLogo } from '../components/DukanGoLogo';
import { PortalSkeleton } from '../components/PortalSkeleton';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { TripSummaryModal } from '../components/rider/TripSummaryModal';
import { RiderPocketTab } from '../components/rider/RiderPocketTab';

type RiderTab = 'requests' | 'active' | 'earnings' | 'profile';

export const RiderPortal: React.FC = () => {
  const { user, authReady, signOutUser } = useAuth();
  const { notify } = useToast();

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
  const [area, setArea] = useState('Brass Market & Model Town, Rewari');
  const [idCardUrl, setIdCardUrl] = useState('');
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const prevAvailableRef = useRef<Set<string>>(new Set());
  const availableInitRef = useRef(false);
  const prevReturningRef = useRef<Set<string>>(new Set());
  const riderIsOnlineRef = useRef(false);
  const riderUidRef = useRef<string | null>(null);
  const myOrdersRef = useRef<OrderDoc[]>([]);

  // Live operational state
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_MASTER_RATE_CARD);
  const [availableOrders, setAvailableOrders] = useState<OrderDoc[]>([]);
  const [myOrders, setMyOrders] = useState<OrderDoc[]>([]);
  const [tab, setTab] = useState<RiderTab>('requests');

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
  const hadRiderRef = useRef(false);
  const prevStatusRef = useRef<string | null>(null);
  const prevOnlineRef = useRef<boolean | null>(null);

  useEffect(() => {
    riderIsOnlineRef.current = Boolean(rider?.isOnline);
    riderUidRef.current = rider?.uid ?? null;
  }, [rider?.isOnline, rider?.uid]);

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

    return () => {
      active = false;
      unsubRider();
      unsubRate();
    };
  }, [authReady, user]);

  // Pre-fill rejected rider details when editing to resubmit
  useEffect(() => {
    if (rider && editingRejected) {
      setFullName((v) => v || rider.name);
      setArea(rider.area || 'Brass Market & Model Town, Rewari');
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

    const u1 = subscribeAvailableOrdersForRider((list) => {
      const prev = prevAvailableRef.current;
      const initialized = availableInitRef.current;
      const next = new Set<string>();
      list.forEach((o) => {
        next.add(o.id);
        if (initialized && !prev.has(o.id) && riderIsOnlineRef.current) {
          sendLocalNotification(
            `New Delivery Request (${o.orderNumber})`,
            `Pickup: ${o.shopName} · Earn ₹${o.riderEarningAmount ?? o.riderEarning} (${o.paymentMode === 'COD' ? 'COD' : 'PREPAID'})`
          );
        }
      });
      prevAvailableRef.current = next;
      availableInitRef.current = true;
      setAvailableOrders(list);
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
          area,
          idCardUrl: licensePhotoUrl || idCardUrl,
          aadhaarNumber,
          aadhaarPhotoUrl,
          panNumber: panNumber.toUpperCase(),
          panPhotoUrl,
          licensePhotoUrl,
          rcNumber: (rcNumber || vehicleNumber).toUpperCase(),
          rcPhotoUrl,
          lat: REWARI_DEFAULT_COORDS.lat,
          lng: REWARI_DEFAULT_COORDS.lng,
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

  const rankedRequests = useMemo(() => {
    if (!rider) return [];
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
        return {
          order,
          myDistanceKm,
          pickupInfo,
          rainSurge,
          estimatedEarning,
          isCod,
          codBlocked,
          isNearestMatch: order.matchedRiderId === rider.uid,
        };
      })
      .sort((a, b) => a.myDistanceKm - b.myDistanceKm);
  }, [availableOrders, rider, rateCard, pocketSnapshot]);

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

  const handleToggleOnline = async () => {
    if (!rider || rider.approvalStatus !== 'APPROVED') return;
    if (!rider.isOnline && pocketSnapshot.shouldAutoOffline) {
      notify(
        `Available Cash Limit is ${formatINR(pocketSnapshot.availableCashLimit)}. Deposit COD cash in Pocket tab before going Online.`,
        'error'
      );
      setTab('earnings');
      return;
    }
    try {
      await updateRiderOnlineStatus(rider.uid, !rider.isOnline);
      notify(
        !rider.isOnline ? 'You are now Online and ready for orders' : 'You are now Offline',
        !rider.isOnline ? 'success' : 'info'
      );
    } catch {
      notify('Could not update online status.', 'error');
    }
  };

  const handleAcceptRequest = async (order: OrderDoc) => {
    if (!rider || busyOrdersRef.current.has(order.id)) return;
    busyOrdersRef.current.add(order.id);
    setBusyOrders((prev) => ({ ...prev, [order.id]: 'assign' }));
    try {
      await assignRiderToOrder(order, rider, kyc?.phone || '', rateCard);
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
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 px-3 sm:px-4 py-6 sm:py-8 pt-safe pb-safe pl-safe pr-safe">
        <form
          onSubmit={handleSubmitKyc}
          className="dg-fade-up mx-auto my-auto w-full max-w-xl rounded-3xl border border-neutral-200/80 bg-white/95 backdrop-blur-md p-5 sm:p-8 shadow-xl space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {sanitizeUrl(profilePhotoUrl) ? (
                <img
                  src={sanitizeUrl(profilePhotoUrl)}
                  alt="Rider"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 rounded-2xl object-cover border border-neutral-200 shadow-xs"
                />
              ) : (
                <DukanGoLogo size="md" className="shrink-0" />
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-neutral-950 truncate">
                  {editingRejected ? 'Resubmit Rider KYC' : 'Rider Partner Registration'}
                </h1>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Once Admin approves your KYC, you can go online &amp; accept prepaid orders immediately.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="text-xs font-semibold text-neutral-500 hover:text-neutral-900 shrink-0 cursor-pointer"
            >
              Sign out
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Full Name *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Verified Mobile Number *</span>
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
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 font-bold'
                    : 'border-neutral-300'
                }`}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Email (optional)</span>
              <input
                type="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rider@example.com"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Area in Rewari *</span>
              <input
                type="text"
                required
                maxLength={160}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm"
              />
            </label>

            <div className="sm:col-span-2 border-t border-neutral-100 pt-3">
              <p className="text-xs font-bold text-neutral-950">
                1. Aadhaar Card &amp; PAN Card (Number + Live Photo)
              </p>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Aadhaar Number *</span>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={20}
                value={aadhaarNumber}
                onChange={(e) => setAadhaarNumber(e.target.value)}
                placeholder="1234 5678 9012"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">PAN Card Number *</span>
              <input
                type="text"
                required
                maxLength={16}
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                placeholder="ABCDE1234F"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 font-mono text-sm uppercase"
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

            <div className="sm:col-span-2 border-t border-neutral-100 pt-3">
              <p className="text-xs font-bold text-neutral-950">
                2. Bike Driving License &amp; Bike RC (Number + Live Photo)
              </p>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Bike Model *</span>
              <input
                type="text"
                required
                maxLength={60}
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Honda Activa / Splendor"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Bike RC / Number Plate *</span>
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
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 font-mono text-sm uppercase"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700">Driving License Number *</span>
              <input
                type="text"
                required
                minLength={4}
                maxLength={60}
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                placeholder="HR36 20210012345"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 font-mono text-sm uppercase"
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

            <div className="sm:col-span-2 border-t border-neutral-100 pt-3">
              <p className="text-xs font-bold text-neutral-950">3. Live Selfie Upload</p>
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
                className="min-h-[50px] rounded-2xl border border-neutral-300 px-6 text-sm font-bold text-neutral-800 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submittingKyc}
              className="min-h-[50px] flex-1 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-6 text-sm font-bold text-white shadow-md shadow-orange-500/20 hover:brightness-105 active:scale-[0.97] disabled:bg-none disabled:bg-neutral-300 disabled:shadow-none transition cursor-pointer"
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
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 px-4 py-10 pt-safe pb-safe pl-safe pr-safe">
        <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-rose-200 bg-white/95 backdrop-blur-md p-6 sm:p-7 text-center shadow-xl space-y-4">
          <div className="flex justify-center">
            <DukanGoLogo size="sm" showWordmark wordmarkSuffix="Rider" />
          </div>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-700">
            <Trash2 className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-neutral-950">
            Account Removed by Admin
          </h1>
          <p className="text-sm text-neutral-600 leading-relaxed">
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
              className="min-h-[42px] w-full rounded-xl border border-neutral-200 text-xs font-bold text-neutral-700 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Pending / Blocked / Rejected screen (auto-flips live when Admin approves!)
  if (rider.approvalStatus !== 'APPROVED') {
    const isRejected = rider.approvalStatus === 'REJECTED';
    const isBlocked = rider.approvalStatus === 'BLOCKED';
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#f9f2e8]/45 px-4 py-10 pt-safe pb-safe pl-safe pr-safe">
        <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-neutral-200 bg-white/95 backdrop-blur-md p-6 sm:p-7 text-center shadow-xl space-y-4">
          <div className="flex justify-center">
            <DukanGoLogo size="sm" showWordmark wordmarkSuffix="Rider" />
          </div>
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
              isRejected || isBlocked ? 'bg-rose-50 text-rose-700' : 'bg-orange-50 text-orange-700'
            }`}
          >
            {isRejected || isBlocked ? (
              <AlertTriangle className="h-8 w-8" />
            ) : (
              <Clock className="h-8 w-8" />
            )}
          </div>
          <h1 className="text-2xl font-extrabold text-neutral-950">
            {isRejected
              ? 'Rider KYC Rejected'
              : isBlocked
                ? 'Account Blocked by Admin'
                : 'Rider Verification Pending'}
          </h1>
          <p className="text-sm text-neutral-600">
            {isRejected
              ? 'Please update your license/vehicle details and resubmit for approval.'
              : isBlocked
                ? 'Your delivery partner account is currently blocked. Please contact operations.'
                : 'Your KYC has been received. This screen unlocks automatically the instant Admin approves your account.'}
          </p>
          <div className="rounded-2xl bg-neutral-50 p-4 text-left text-xs space-y-1.5 border border-neutral-100">
            <p>
              <strong>Rider:</strong> {rider.name}
            </p>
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
              className="min-h-[46px] w-full rounded-2xl bg-orange-600 text-sm font-bold text-white cursor-pointer"
            >
              Update &amp; Resubmit KYC
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="min-h-[42px] w-full rounded-xl border border-neutral-200 text-xs font-bold text-neutral-700 cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-white text-neutral-950">
      {/* Standalone Rider Header — ZERO links to Customer/Shopkeeper/Admin */}
      <header className="shrink-0 z-30 border-b border-neutral-200/80 dg-glass-strong pt-safe pl-safe pr-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <DukanGoLogo size="xs" showWordmark wordmarkSuffix="Rider" />
            <span className="hidden md:inline text-xs font-medium text-neutral-500 truncate">
              · {rider.name}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMapPickerOpen(true)}
              aria-label="Pin My Location"
              title="Pin My Location on Map"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-orange-600 hover:bg-orange-50 cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
            </button>
            <ThemeToggleButton />
            <PWAInstallButton compact />
            <button
              type="button"
              role="switch"
              aria-checked={rider.isOnline}
              onClick={() => void handleToggleOnline()}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap active:scale-[0.97] transition cursor-pointer ${
                rider.isOnline
                  ? 'bg-emerald-700 text-white shadow-sm hover:bg-emerald-800'
                  : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
              }`}
            >
              {rider.isOnline ? (
                <span className="relative flex h-2 w-2">
                  <span className="dg-pulse-ring h-2 w-2 rounded-full bg-emerald-300" />
                </span>
              ) : (
                <Power className="h-3.5 w-3.5" />
              )}
              <span>{rider.isOnline ? 'Online' : 'Offline'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="dg-scroll-body w-full pl-safe pr-safe">
        <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-12">
        {/* Desktop tabs */}
        <div className="mb-6 hidden lg:flex items-center justify-between border-b border-neutral-200 pb-3">
          <div className="flex items-center gap-1">
            {(
              [
                {
                  id: 'requests',
                  label:
                    rankedRequests.length > 0 ? `Requests (${rankedRequests.length})` : 'Requests',
                },
                {
                  id: 'active',
                  label: activeTrips.length > 0 ? `Active Trip (${activeTrips.length})` : 'Active Trip',
                },
                { id: 'earnings', label: 'Pocket & Earnings' },
                { id: 'profile', label: 'Profile & KYC' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-xs text-neutral-600">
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

        {/* REQUESTS */}
        {tab === 'requests' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950">
              Nearby Delivery Requests
            </h1>

            {pocketSnapshot.shouldAutoOffline && (
              <button
                type="button"
                onClick={() => setTab('earnings')}
                className="flex w-full items-start gap-3 rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-left text-rose-950 cursor-pointer"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold">Auto-Offline: Deposit COD Cash Required</p>
                  <p className="text-xs text-rose-800">
                    Available Cash Limit: {formatINR(pocketSnapshot.availableCashLimit)}. Tap to open Pocket &amp; submit UPI deposit.
                  </p>
                </div>
              </button>
            )}

            {!rider.isOnline ? (
              <div className="rounded-3xl border border-neutral-200 bg-neutral-50 py-14 text-center px-4">
                <Bike className="mx-auto h-8 w-8 text-neutral-400" />
                <p className="mt-3 text-base font-bold text-neutral-900">You are currently offline</p>
                <p className="mt-1 text-sm text-neutral-600">
                  Go online to receive prepaid pickup requests near {rider.area}.
                </p>
                <button
                  type="button"
                  onClick={() => void handleToggleOnline()}
                  className="mt-5 min-h-[46px] rounded-xl bg-emerald-700 px-6 text-sm font-bold text-white cursor-pointer"
                >
                  Go Online Now
                </button>
              </div>
            ) : rankedRequests.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 bg-neutral-50 py-14 text-center px-4">
                <p className="text-base font-bold text-neutral-900">No ready requests right now</p>
                <p className="mt-1 text-sm text-neutral-600">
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
                {rankedRequests.map(
                  ({
                    order,
                    myDistanceKm,
                    pickupInfo,
                    rainSurge,
                    estimatedEarning,
                    isCod,
                    codBlocked,
                    isNearestMatch,
                  }) => {
                    const outOfRange = !pickupInfo.isWithinAssignLimit;
                    const acceptDisabled =
                      Boolean(busyOrders[order.id]) || outOfRange || codBlocked;
                    const acceptLabel =
                      busyOrders[order.id] === 'assign'
                        ? 'Accepting...'
                        : outOfRange
                          ? `Too Far (>${pickupInfo.maxAssignKm} km)`
                          : codBlocked
                            ? pocketSnapshot.tier.prepaidOnly
                              ? 'Prepaid Only Tier'
                              : `Low Cash Limit (${formatINR(pocketSnapshot.availableCashLimit)})`
                            : 'Accept Delivery';

                    return (
                      <article
                        key={order.id}
                        className="rounded-3xl border-2 border-neutral-950 bg-white p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {isCod ? (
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
                          <span className="text-xs font-bold text-orange-700 whitespace-nowrap">
                            {isNearestMatch ? 'Nearest Rider Match' : 'Available Request'}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs text-neutral-500">
                              {order.orderNumber} · {myDistanceKm} km from you
                            </p>
                            <h2 className="mt-0.5 text-lg font-extrabold text-neutral-950">
                              {order.shopName}
                            </h2>
                            <p className="text-xs text-neutral-600">
                              Pickup: {order.shopAddress} · {order.distanceKm} km drop
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                              {pickupInfo.pickupBonus > 0 && (
                                <span className="rounded-md bg-orange-50 px-2 py-0.5 text-orange-800">
                                  +{formatINR(pickupInfo.pickupBonus)} pickup bonus
                                </span>
                              )}
                              {rainSurge > 0 && (
                                <span className="rounded-md bg-sky-50 px-2 py-0.5 text-sky-800">
                                  +{formatINR(rainSurge)} rain surge
                                </span>
                              )}
                              {isCod && (
                                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-900">
                                  Item bill: {formatINR(order.subtotal)}
                                </span>
                              )}
                            </div>
                            {order.prepTimeMinutes && (
                              <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-neutral-900">
                                <Clock className="h-3.5 w-3.5 text-orange-600" />
                                Ready in ~{order.prepTimeMinutes} min
                              </p>
                            )}
                          </div>
                          <div className="rounded-2xl bg-neutral-100 px-3.5 py-2 text-right shrink-0">
                            <p className="text-[11px] font-semibold text-neutral-600">Trip Earning</p>
                            <p className="font-mono text-xl font-extrabold text-neutral-950 tabular-nums">
                              {formatINR(estimatedEarning)}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-neutral-50 p-3.5 text-sm">
                          <div className="flex items-start gap-2">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                            <div>
                              <p className="text-xs font-semibold text-neutral-500">Drop Location</p>
                              <p className="text-sm font-medium text-neutral-950">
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
                            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
                          >
                            <span>Route to Shop</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            disabled={acceptDisabled}
                            onClick={() => void handleAcceptRequest(order)}
                            className="min-h-[46px] rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-3 text-sm font-bold text-white shadow-sm hover:brightness-105 active:scale-[0.97] disabled:bg-none disabled:bg-neutral-300 disabled:text-neutral-700 disabled:cursor-not-allowed transition cursor-pointer"
                          >
                            {acceptLabel}
                          </button>
                        </div>
                      </article>
                    );
                  }
                )}
              </div>
            )}
          </div>
        )}

        {/* ACTIVE TRIP — Strictly NO Cancel Button for Rider */}
        {tab === 'active' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950">
              Active Delivery Trip
            </h1>

            {activeTrips.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 bg-neutral-50 py-14 text-center">
                <p className="text-base font-bold text-neutral-900">No active trip in progress</p>
                <button
                  type="button"
                  onClick={() => setTab('requests')}
                  className="mt-4 min-h-[44px] rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white cursor-pointer"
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
                    className={`grid grid-cols-1 gap-6 rounded-3xl border bg-white p-5 sm:p-6 lg:grid-cols-12 ${
                      isReturning ? 'border-rose-400' : 'border-neutral-200'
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
                        <span className="font-mono text-xs font-bold text-neutral-950 tabular-nums">
                          Est. Earn {formatINR(order.riderEarningAmount ?? order.riderEarning)}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs font-semibold text-neutral-500">
                            {order.orderNumber}
                            {order.prepTimeMinutes ? ` · Ready in ${order.prepTimeMinutes} min` : ''}
                          </p>
                          <h2 className="mt-0.5 text-xl font-extrabold text-neutral-950">
                            {isReturning || !order.pickupVerified ? order.shopName : order.customerName}
                          </h2>
                          <p className="text-xs text-neutral-600">
                            {isReturning || !order.pickupVerified
                              ? order.shopAddress
                              : order.deliveryAddress}
                          </p>
                        </div>
                        {order.customerPhone && (
                          <a
                            href={`tel:${order.customerPhone}`}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-xs font-semibold text-neutral-900 shrink-0"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>Call</span>
                          </a>
                        )}
                      </div>

                      <LiveRouteMap order={order} compact />

                      <div className="grid grid-cols-2 gap-2.5">
                        <a
                          href={buildGoogleMapsDirectionsUrl(order.shopLat, order.shopLng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-900"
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
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-900"
                          >
                            <span>Navigate to Drop</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleStepRouteProgress(order)}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-800 cursor-pointer"
                          >
                            Update Return GPS
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4 lg:col-span-6">
                      {isReturning ? (
                        <div className="rounded-2xl border-2 border-rose-700 bg-rose-50/50 p-5 space-y-4">
                          <div className="flex items-center gap-2 text-rose-800">
                            <RotateCcw className="h-5 w-5" />
                            <h3 className="text-base font-bold">Confirm Return to Shop</h3>
                          </div>
                          <p className="text-sm text-neutral-700">
                            Hand the cancelled package back to <strong>{order.shopName}</strong> and enter the 4-digit Return OTP shown on the shopkeeper&apos;s screen.
                          </p>
                          <div className="rounded-xl bg-white p-3.5 text-xs space-y-1.5 border border-rose-200">
                            <div className="flex justify-between">
                              <span className="text-neutral-600">Base Pay + Distance</span>
                              <span className="font-mono font-bold tabular-nums">
                                {formatINR(
                                  (order.earningsBreakdown?.basePay || rateCard.BASE_PAY) +
                                    (order.earningsBreakdown?.distancePay || 0)
                                )}
                              </span>
                            </div>
                            <div className="flex justify-between text-rose-800">
                              <span>
                                Return Pay ({order.earningsBreakdown?.returnDistanceKm || 0} km × ₹
                                {rateCard.RETURN_PER_KM_RATE})
                              </span>
                              <span className="font-mono font-bold tabular-nums">
                                +{formatINR(order.earningsBreakdown?.returnPay || 0)}
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-neutral-200 pt-1.5 font-bold text-neutral-950">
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
                              className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-rose-300 bg-white px-3 font-mono text-base sm:text-lg font-bold tracking-[0.2em] text-neutral-950 focus:border-rose-700 focus:outline-none"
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
                                ? 'border-emerald-200 bg-emerald-50'
                                : 'border-neutral-950 bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <KeyRound
                                  className={`h-4 w-4 ${
                                    order.pickupVerified ? 'text-emerald-700' : 'text-orange-600'
                                  }`}
                                />
                                <h3 className="text-sm font-bold text-neutral-950">
                                  Step 1: Enter Pickup OTP
                                </h3>
                              </div>
                              {order.pickupVerified && (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                                  <CheckCircle2 className="h-4 w-4" /> Picked Up
                                </span>
                              )}
                            </div>

                            {!order.pickupVerified && (
                              <div className="mt-3 space-y-2.5">
                                <p className="text-xs text-neutral-600">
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
                                    className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 font-mono text-base sm:text-lg font-bold tracking-[0.2em]"
                                  />
                                  <button
                                    type="button"
                                    disabled={Boolean(busyOrders[order.id])}
                                    onClick={() => void handlePickupVerify(order)}
                                    className="min-h-[46px] shrink-0 rounded-xl bg-neutral-950 px-3.5 sm:px-5 text-xs sm:text-sm font-bold text-white active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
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
                                ? 'border-neutral-200 bg-white'
                                : 'border-neutral-100 bg-neutral-50 opacity-60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <Navigation
                                  className={`h-4 w-4 shrink-0 ${
                                    isWatchingGps ? 'text-orange-600' : 'text-neutral-500'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <h3 className="text-sm font-bold text-neutral-950">
                                    Step 2: Live GPS Sharing
                                  </h3>
                                  <p className="font-mono text-[11px] text-neutral-600 tabular-nums truncate">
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
                                  className="min-h-[36px] rounded-xl border border-neutral-300 px-3 text-xs font-bold text-neutral-800 cursor-pointer disabled:cursor-not-allowed"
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
                                      : 'bg-neutral-950 text-white'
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
                                ? 'border-neutral-950 bg-white'
                                : 'border-neutral-100 bg-neutral-50 opacity-60'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 text-emerald-700" />
                              <h3 className="text-sm font-bold text-neutral-950">
                                Step 3: Enter Delivery OTP
                              </h3>
                            </div>
                            {order.pickupVerified && (
                              <div className="mt-3 space-y-2.5">
                                <p className="text-xs text-neutral-600">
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
                                    className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 font-mono text-base sm:text-lg font-bold tracking-[0.2em]"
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

                      <p className="text-xs text-neutral-500">
                        Only the customer can cancel an order. Riders cannot cancel after accepting a delivery.
                      </p>

                      {error && (
                        <p role="alert" className="text-xs font-semibold text-rose-700">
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
              <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950">
                Pocket &amp; Earnings
              </h1>
              <p className="font-mono text-xs text-neutral-500">
                ₹{rateCard.riderTier1Pay} (0–{rateCard.deliveryTier1MaxKm} km) · ₹{rateCard.riderTier2Pay} (–{rateCard.deliveryTier2MaxKm} km) · +₹{rateCard.riderExtraPerKm}/km · +₹{rateCard.pickupBonusPerKm}/km pickup
              </p>
            </div>

            <RiderPocketTab rider={rider} />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-3xl bg-neutral-950 p-6 text-white">
                <p className="text-xs font-medium text-neutral-400">Total Trip Earnings</p>
                <p className="mt-2 font-mono text-4xl font-extrabold tabular-nums">
                  {formatINR(totalTripEarnings)}
                </p>
                <p className="mt-1.5 text-xs text-neutral-300">
                  Includes delivery, pickup bonus, rain surge &amp; return payouts
                </p>
              </div>
              <div className="rounded-3xl border border-neutral-200 bg-white p-6">
                <p className="text-xs font-medium text-neutral-500">Completed Trips</p>
                <p className="mt-2 font-mono text-4xl font-extrabold text-neutral-950 tabular-nums">
                  {completedTrips.length}
                </p>
                <p className="mt-1.5 text-xs text-emerald-700 font-semibold">
                  All trips verified with OTP
                </p>
              </div>
            </div>

            <section className="overflow-hidden rounded-3xl border border-neutral-200 bg-white">
              <div className="border-b border-neutral-100 px-5 py-4">
                <h2 className="text-base font-bold text-neutral-950">
                  Completed Deliveries &amp; Returns
                </h2>
              </div>
              {completedTrips.length === 0 ? (
                <p className="p-8 text-center text-sm text-neutral-500">No completed trips yet.</p>
              ) : (
                <div className="divide-y divide-neutral-100">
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
                          <p className="text-sm font-bold text-neutral-950">
                            {order.orderNumber} · {order.shopName}
                            {isReturn && (
                              <span className="ml-2 text-xs font-bold text-rose-700">
                                (Returned to Shop)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-neutral-600">
                            {b
                              ? `${b.totalDistanceKm} km · ${b.durationMinutes} min`
                              : `${order.distanceKm} km`}{' '}
                            · {formatTime(order.completedAt || order.updatedAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
                            +{formatINR(tripEarn)} earned
                          </p>
                          {isCod ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                              COD · -{formatINR(order.subtotal)} item bill
                            </span>
                          ) : (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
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
          <div className="dg-fade-up mx-auto max-w-xl rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {sanitizeUrl(rider.photoUrl || user.photoURL) ? (
                  <img
                    src={sanitizeUrl(rider.photoUrl || user.photoURL)}
                    alt={rider.name}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover border border-neutral-200"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <Bike className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-extrabold text-neutral-950 truncate">{rider.name}</h1>
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Approved Delivery Partner
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-xs font-bold text-neutral-700 hover:bg-neutral-50 active:scale-[0.97] transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
            <div className="divide-y divide-neutral-100 text-sm">
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-neutral-500 shrink-0">Vehicle</span>
                <span className="font-semibold text-right">{rider.vehicle}</span>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-neutral-500 shrink-0">Area</span>
                <span className="font-semibold text-right">{rider.area}</span>
              </div>
              {kyc && (
                <>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="text-neutral-500 shrink-0">Phone</span>
                    <span className="font-mono font-semibold">{kyc.phone}</span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="text-neutral-500 shrink-0">Driving License</span>
                    <span className="font-mono font-semibold text-right">{kyc.licenseNumber}</span>
                  </div>
                  <div className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-neutral-500">KYC Docs</span>
                    <div className="flex flex-wrap justify-end gap-1.5 text-[11px] font-bold">
                      {kyc.aadhaarPhotoUrl && (
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800">Aadhaar ✓</span>
                      )}
                      {kyc.panPhotoUrl && (
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800">PAN ✓</span>
                      )}
                      {(kyc.licensePhotoUrl || kyc.idCardUrl) && (
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800">License ✓</span>
                      )}
                      {kyc.rcPhotoUrl && (
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800">Bike RC ✓</span>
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
        className="fixed left-3 right-3 bottom-0 z-50 mb-[max(12px,env(safe-area-inset-bottom))] grid grid-cols-4 items-center rounded-2xl border border-neutral-200/80 dg-glass-strong py-1 shadow-[0_8px_30px_rgba(10,10,10,0.12)] lg:hidden"
      >
        {(
          [
            { id: 'requests', label: 'Requests', icon: ListChecks, badge: rankedRequests.length },
            { id: 'active', label: 'Active', icon: Bike, badge: activeTrips.length },
            { id: 'earnings', label: 'Pocket', icon: IndianRupee, badge: 0 },
            { id: 'profile', label: 'Profile', icon: UserCheck, badge: 0 },
          ] as const
        ).map(({ id, label, icon: Icon, badge }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold cursor-pointer transition ${
              tab === id ? 'text-[#ff5a1f]' : 'text-neutral-500'
            }`}
          >
            <span className="relative">
              <Icon className="h-5 w-5" />
              {badge > 0 && (
                <span className="dg-pop absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-neutral-950 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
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
        subtitle="Helps assign nearby Rewari orders and starts live tracking accurately."
        onConfirm={(loc) => {
          if (rider) {
            void updateRiderCoords(rider.uid, Number(loc.lat.toFixed(6)), Number(loc.lng.toFixed(6)))
              .then(() => notify('Rider location updated on map!', 'success'))
              .catch(() => notify('Could not update location', 'error'));
          }
          setMapPickerOpen(false);
        }}
        onClose={() => setMapPickerOpen(false)}
      />
    </div>
  );
};
