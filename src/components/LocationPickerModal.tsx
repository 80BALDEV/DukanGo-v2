import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { Crosshair, Loader2, MapPin, X } from 'lucide-react';
import { REWARI_DEFAULT_COORDS } from '../constants/categories';
import { reverseGeocodeWithRegion } from '../utils/location';

export interface PickedLocation {
  lat: number;
  lng: number;
  address: string;
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  streetNumber?: string;
}

interface LocationPickerModalProps {
  open: boolean;
  initialLat?: number;
  initialLng?: number;
  initialAddress?: string;
  title?: string;
  subtitle?: string;
  onConfirm: (loc: PickedLocation) => void;
  onClose: () => void;
}

export const LocationPickerModal: React.FC<LocationPickerModalProps> = ({
  open,
  initialLat,
  initialLng,
  initialAddress = '',
  title = 'Pin Exact Location',
  subtitle = 'Tap anywhere on the map or drag the pin to your exact doorstep.',
  onConfirm,
  onClose,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const startLat =
    typeof initialLat === 'number' && Number.isFinite(initialLat) && initialLat !== 0
      ? initialLat
      : REWARI_DEFAULT_COORDS.lat;
  const startLng =
    typeof initialLng === 'number' && Number.isFinite(initialLng) && initialLng !== 0
      ? initialLng
      : REWARI_DEFAULT_COORDS.lng;

  const [lat, setLat] = useState(startLat);
  const [lng, setLng] = useState(startLng);
  const [address, setAddress] = useState(initialAddress);
  const [pickedState, setPickedState] = useState('');
  const [pickedDistrict, setPickedDistrict] = useState('');
  const [pickedCity, setPickedCity] = useState('');
  const [pickedPincode, setPickedPincode] = useState('');
  const [pickedStreet, setPickedStreet] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [gpsError, setGpsError] = useState('');

  useEffect(() => {
    if (!open) return;
    setLat(startLat);
    setLng(startLng);
    setAddress(initialAddress);
    setPickedState('');
    setPickedDistrict('');
    setPickedCity('');
    setPickedPincode('');
    setPickedStreet('');
    setGpsError('');
  }, [open, startLat, startLng, initialAddress]);

  const updateCoords = (nextLat: number, nextLng: number, fetchAddr = true) => {
    setLat(nextLat);
    setLng(nextLng);
    if (markerRef.current) {
      markerRef.current.setLatLng([nextLat, nextLng]);
    }
    if (mapRef.current) {
      mapRef.current.panTo([nextLat, nextLng], { animate: true });
    }
    if (fetchAddr) {
      setGeocoding(true);
      void reverseGeocodeWithRegion(nextLat, nextLng)
        .then((resolved) => {
          if (resolved.address) setAddress(resolved.address);
          if (resolved.state) setPickedState(resolved.state);
          if (resolved.district) setPickedDistrict(resolved.district);
          if (resolved.city) setPickedCity(resolved.city);
          if (resolved.pincode) setPickedPincode(resolved.pincode);
          if (resolved.streetNumber) setPickedStreet(resolved.streetNumber);
        })
        .finally(() => setGeocoding(false));
    }
  };

  useEffect(() => {
    if (!open || !mapElRef.current) return;

    const pinIcon = L.divIcon({
      className: 'dg-custom-pin',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#ea580c;border:3px solid #fff;box-shadow:0 6px 18px rgba(0,0,0,0.35);color:#fff;font-size:18px;font-weight:bold;">●</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    const map = L.map(mapElRef.current, {
      center: [startLat, startLng],
      zoom: 16,
      zoomControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([startLat, startLng], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map);
    markerRef.current = marker;

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      updateCoords(pos.lat, pos.lng, true);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      updateCoords(e.latlng.lat, e.latlng.lng, true);
    });

    // Ensure tiles size correctly once modal finishes painting
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleAutoDetect = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('GPS not supported on this device. Please tap the map to pin.');
      return;
    }
    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDetecting(false);
        updateCoords(pos.coords.latitude, pos.coords.longitude, true);
        mapRef.current?.setView([pos.coords.latitude, pos.coords.longitude], 17);
      },
      () => {
        setDetecting(false);
        setGpsError('Could not auto-detect GPS. Drag or tap the map to pick your exact spot.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex w-full max-w-xl max-h-[94dvh] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl dark:bg-neutral-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-white/10">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
              <MapPin className="h-4 w-4 text-orange-600 shrink-0" />
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map picker"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Leaflet Map */}
        <div className="relative w-full h-[300px] sm:h-[340px] bg-neutral-100 dark:bg-neutral-800">
          <div ref={mapElRef} className="h-full w-full z-0" />
          <button
            type="button"
            onClick={handleAutoDetect}
            disabled={detecting}
            className="absolute right-3 bottom-3 z-[400] inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-neutral-900 shadow-lg border border-neutral-200 hover:bg-neutral-50 dark:bg-neutral-900 dark:text-white dark:border-white/15 cursor-pointer"
          >
            {detecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-600" />
            ) : (
              <Crosshair className="h-3.5 w-3.5 text-orange-600" />
            )}
            <span>{detecting ? 'Detecting...' : 'Use My GPS'}</span>
          </button>
        </div>

        {/* Address & Confirm */}
        <div className="space-y-3 p-4 sm:p-5 pb-safe">
          {gpsError && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              {gpsError}
            </p>
          )}

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-bold text-neutral-700 dark:text-neutral-200">
                Selected Address (editable)
              </span>
              <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                {geocoding ? 'Finding address...' : `${lat.toFixed(5)}, ${lng.toFixed(5)}`}
              </span>
            </div>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House no., street, landmark, city, state"
              className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 focus:border-orange-500 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            {(pickedCity || pickedDistrict || pickedState || pickedPincode) && (
              <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Detected: {[pickedCity, pickedDistrict, pickedState, pickedPincode].filter(Boolean).join(', ')}
              </p>
            )}
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-neutral-200 px-4 text-xs font-bold text-neutral-700 hover:bg-neutral-50 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  lat,
                  lng,
                  address: address.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                  ...(pickedState ? { state: pickedState } : {}),
                  ...(pickedDistrict ? { district: pickedDistrict } : {}),
                  ...(pickedCity ? { city: pickedCity } : {}),
                  ...(pickedPincode ? { pincode: pickedPincode } : {}),
                  ...(pickedStreet ? { streetNumber: pickedStreet } : {}),
                })
              }
              className="flex-1 min-h-[44px] rounded-xl bg-neutral-950 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-orange-600 dark:hover:bg-orange-500 cursor-pointer"
            >
              Confirm Exact Location
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
