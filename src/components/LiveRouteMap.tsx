import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Bike, ExternalLink, MapPin, Navigation, Store } from 'lucide-react';
import { OrderDoc } from '../types/firebase';
import { buildGoogleMapsDirectionsUrl, formatCoords } from '../utils/format';

interface LiveRouteMapProps {
  order: OrderDoc;
  compact?: boolean;
}

export const LiveRouteMap: React.FC<LiveRouteMapProps> = ({ order, compact = false }) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const shopMarkerRef = useRef<L.Marker | null>(null);
  const dropMarkerRef = useRef<L.Marker | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const didFitRef = useRef(false);

  const isReturning = order.status === 'RETURNING_TO_SHOP';
  const isReturned = order.status === 'RETURNED_TO_SHOP';
  const isDelivered = order.status === 'DELIVERED';
  const progress = Math.max(0, Math.min(100, order.routeProgress || 0));

  const etaRemaining =
    isDelivered || isReturned
      ? 0
      : isReturning
        ? Math.max(1, Math.round((progress / 100) * 12))
        : Math.max(1, Math.round(((100 - progress) / 100) * 14));

  const mapsUrl = isReturning
    ? buildGoogleMapsDirectionsUrl(order.shopLat, order.shopLng, order.riderLat, order.riderLng)
    : order.status === 'PICKED_UP'
      ? buildGoogleMapsDirectionsUrl(
          order.customerLat,
          order.customerLng,
          order.riderLat,
          order.riderLng
        )
      : buildGoogleMapsDirectionsUrl(order.shopLat, order.shopLng);

  const routeStroke = isReturning ? '#BE123C' : '#EA580C';

  // Initialize real interactive Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [order.shopLat || 28.198, order.shopLng || 76.618],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    didFitRef.current = false;

    const t = window.setTimeout(() => map.invalidateSize(), 160);

    return () => {
      window.clearTimeout(t);
      map.remove();
      mapRef.current = null;
      shopMarkerRef.current = null;
      dropMarkerRef.current = null;
      riderMarkerRef.current = null;
      routeLineRef.current = null;
      didFitRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id]);

  // Update markers & polyline in real time as rider coordinates stream from Firestore
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const shopPt: L.LatLngExpression = [order.shopLat || 28.198, order.shopLng || 76.618];
    const dropPt: L.LatLngExpression = [order.customerLat || 28.199, order.customerLng || 76.621];
    const hasRiderCoords =
      typeof order.riderLat === 'number' &&
      typeof order.riderLng === 'number' &&
      order.riderLat !== 0 &&
      order.riderLng !== 0;
    const riderPt: L.LatLngExpression = hasRiderCoords ? [order.riderLat, order.riderLng] : shopPt;

    const shopIcon = L.divIcon({
      className: 'dg-map-marker',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#0A0A0A;border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.3);color:#fff;font-size:11px;font-weight:800;">S</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const dropIcon = L.divIcon({
      className: 'dg-map-marker',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#059669;border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.3);color:#fff;font-size:11px;font-weight:800;">D</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const riderIcon = L.divIcon({
      className: 'dg-map-marker',
      html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;"><span style="position:absolute;inset:0;border-radius:9999px;background:${routeStroke};opacity:0.28;animation:routePulse 1.8s ease-out infinite;"></span><div style="position:relative;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:${routeStroke};border:2.5px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,0.35);color:#fff;font-size:12px;">🛵</div></div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    if (!shopMarkerRef.current) {
      shopMarkerRef.current = L.marker(shopPt, { icon: shopIcon }).addTo(map);
    } else {
      shopMarkerRef.current.setLatLng(shopPt);
    }

    if (!dropMarkerRef.current) {
      dropMarkerRef.current = L.marker(dropPt, { icon: dropIcon }).addTo(map);
    } else {
      dropMarkerRef.current.setLatLng(dropPt);
    }

    if (!isDelivered && !isReturned) {
      if (!riderMarkerRef.current) {
        riderMarkerRef.current = L.marker(riderPt, { icon: riderIcon }).addTo(map);
      } else {
        riderMarkerRef.current.setLatLng(riderPt);
        riderMarkerRef.current.setIcon(riderIcon);
      }
    } else if (riderMarkerRef.current) {
      riderMarkerRef.current.remove();
      riderMarkerRef.current = null;
    }

    const linePts: L.LatLngExpression[] =
      !isDelivered && !isReturned && hasRiderCoords ? [shopPt, riderPt, dropPt] : [shopPt, dropPt];

    if (!routeLineRef.current) {
      routeLineRef.current = L.polyline(linePts, {
        color: routeStroke,
        weight: 4,
        dashArray: '7 7',
        opacity: 0.9,
      }).addTo(map);
    } else {
      routeLineRef.current.setLatLngs(linePts);
      routeLineRef.current.setStyle({ color: routeStroke });
    }

    if (!didFitRef.current) {
      const bounds = L.latLngBounds(linePts);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
      didFitRef.current = true;
    }
  }, [
    order.shopLat,
    order.shopLng,
    order.customerLat,
    order.customerLng,
    order.riderLat,
    order.riderLng,
    order.status,
    isDelivered,
    isReturned,
    routeStroke,
  ]);

  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50 dark:border-white/10 dark:bg-neutral-900">
      <div className={`relative w-full ${compact ? 'h-52' : 'h-64'} bg-neutral-100 dark:bg-neutral-800`}>
        <div ref={mapElRef} className="h-full w-full z-0" />

        <div className="pointer-events-none absolute top-3 left-3 z-[400] flex items-center gap-2 rounded-xl bg-white/95 px-3 py-1.5 shadow-sm backdrop-blur-xs dark:bg-neutral-900/90">
          <Navigation
            className={`h-3.5 w-3.5 ${
              isReturning
                ? 'text-rose-700'
                : order.isLiveTrackingActive
                  ? 'text-orange-600'
                  : 'text-neutral-500'
            }`}
          />
          <span className="font-mono text-[11px] font-semibold text-neutral-900 dark:text-white tabular-nums">
            {formatCoords(order.riderLat, order.riderLng)}
          </span>
        </div>

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-[400] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 rounded-xl bg-white/95 px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-sm backdrop-blur-xs dark:bg-neutral-900/90">
          <div className="flex items-center gap-2 sm:gap-3 text-[10px] sm:text-[11px] font-medium text-neutral-700 dark:text-neutral-300 min-w-0">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Store className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-neutral-950 dark:text-white" /> Shop
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Bike className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${isReturning ? 'text-rose-700' : 'text-orange-600'}`} /> Rider
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <MapPin className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-emerald-700 dark:text-emerald-400" /> Drop
            </span>
          </div>
          <span className="font-mono text-[10px] sm:text-[11px] font-bold text-neutral-950 dark:text-white tabular-nums whitespace-nowrap shrink-0">
            {isDelivered
              ? 'Arrived'
              : isReturned
                ? 'Returned'
                : isReturning
                  ? `~${etaRemaining} min to shop`
                  : `~${etaRemaining} min away`}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-neutral-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-neutral-900">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
            {isReturning
              ? 'Returning to shop after customer cancellation'
              : isReturned
                ? 'Order returned to shop'
                : order.isLiveTrackingActive
                  ? 'Live GPS streaming from rider'
                  : isDelivered
                    ? 'Trip completed in Rewari'
                    : 'Waiting for rider live GPS signal'}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
            {isReturning || isReturned ? order.shopAddress : order.deliveryAddress}
          </p>
        </div>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white whitespace-nowrap shrink-0 ${
            isReturning ? 'bg-rose-700 hover:bg-rose-800' : 'bg-neutral-950 hover:bg-neutral-800 dark:bg-orange-600 dark:hover:bg-orange-700'
          }`}
        >
          <span>{isReturning ? 'Maps to Shop' : 'Google Maps'}</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
};
