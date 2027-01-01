import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { Bike, MapPin, Store } from 'lucide-react';
import { RiderDoc, ShopDoc } from '../../types/firebase';

interface AdminFleetMapCardProps {
  riders: RiderDoc[];
  shops?: ShopDoc[];
  onTheWayRiderIds: Set<string>;
}

function escapePopup(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export const AdminFleetMapCard: React.FC<AdminFleetMapCardProps> = ({
  riders,
  shops = [],
  onTheWayRiderIds,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const didFitRef = useRef(false);

  const counts = useMemo(() => {
    let online = 0;
    let onDelivery = 0;
    let offline = 0;
    for (const r of riders) {
      if (r.approvalStatus !== 'APPROVED') continue;
      if (onTheWayRiderIds.has(r.uid)) onDelivery += 1;
      else if (r.isOnline) online += 1;
      else offline += 1;
    }
    return { online, onDelivery, offline };
  }, [riders, onTheWayRiderIds]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [28.198, 76.618],
      zoom: 13,
      attributionControl: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    const timer = window.setTimeout(() => map.invalidateSize(), 200);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const bounds: [number, number][] = [];

    for (const s of shops) {
      if (s.approvalStatus !== 'APPROVED') continue;
      if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng) || (s.lat === 0 && s.lng === 0)) continue;
      bounds.push([s.lat, s.lng]);
      L.circleMarker([s.lat, s.lng], {
        radius: 7,
        fillColor: '#0ea5e9',
        color: '#ffffff',
        weight: 2,
        fillOpacity: 0.9,
      })
        .bindPopup(`<strong>${escapePopup(s.name)}</strong><br/>Store · ${escapePopup(s.isOpen ? 'Open' : 'Closed')}`)
        .addTo(layer);
    }

    for (const r of riders) {
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng) || (r.lat === 0 && r.lng === 0)) continue;
      bounds.push([r.lat, r.lng]);
      const isOnDelivery = onTheWayRiderIds.has(r.uid);
      const color = isOnDelivery ? '#ff5a36' : r.isOnline ? '#10b981' : '#64748b';
      const label = isOnDelivery ? 'On Delivery' : r.isOnline ? 'Online' : 'Offline';
      L.circleMarker([r.lat, r.lng], {
        radius: isOnDelivery ? 9 : 7,
        fillColor: color,
        color: '#ffffff',
        weight: 2.5,
        fillOpacity: 0.95,
      })
        .bindPopup(`<strong>${escapePopup(r.name)}</strong><br/>${label} · ${escapePopup(r.vehicle)}`)
        .addTo(layer);
    }

    if (bounds.length > 0 && !didFitRef.current) {
      didFitRef.current = true;
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }, [riders, shops, onTheWayRiderIds]);

  return (
    <section className="dg-admin-surface rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <MapPin className="h-4 w-4 dg-admin-accent-text" /> Live Fleet &amp; Stores Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time OpenStreetMap positions of riders and approved partner stores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Online ({counts.online})
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#ff5a36] tabular-nums">
            <Bike className="h-3 w-3" /> On Delivery ({counts.onDelivery})
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500 tabular-nums">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Offline ({counts.offline})
          </span>
          {shops.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-sky-500 tabular-nums">
              <Store className="h-3 w-3" /> Stores ({shops.filter((s) => s.approvalStatus === 'APPROVED').length})
            </span>
          )}
        </div>
      </div>

      <div
        ref={mapElRef}
        className="h-[290px] w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 z-0"
      />
    </section>
  );
};
