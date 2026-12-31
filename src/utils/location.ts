import { REWARI_DEFAULT_COORDS } from '../constants/categories';
import { GeoPoint } from '../types/domain';
import { calcDistanceKm } from './format';

export const INDIAN_STATES: string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const DEFAULT_STATE = 'Haryana';
export const DEFAULT_CITY = 'Rewari';

const STATE_ALIASES: Record<string, string> = {
  'nct of delhi': 'Delhi',
  'new delhi': 'Delhi',
  delhi: 'Delhi',
  'uttar pradesh': 'Uttar Pradesh',
  up: 'Uttar Pradesh',
  'madhya pradesh': 'Madhya Pradesh',
  mp: 'Madhya Pradesh',
  'west bengal': 'West Bengal',
  wb: 'West Bengal',
  'tamil nadu': 'Tamil Nadu',
  tn: 'Tamil Nadu',
  'andhra pradesh': 'Andhra Pradesh',
  ap: 'Andhra Pradesh',
  'himachal pradesh': 'Himachal Pradesh',
  hp: 'Himachal Pradesh',
  'jammu & kashmir': 'Jammu and Kashmir',
  'j&k': 'Jammu and Kashmir',
  orissa: 'Odisha',
  pondicherry: 'Puducherry',
  uttaranchal: 'Uttarakhand',
};

const CITY_TO_STATE_HINTS: Record<string, string> = {
  rewari: 'Haryana',
  gurugram: 'Haryana',
  gurgaon: 'Haryana',
  faridabad: 'Haryana',
  hisar: 'Haryana',
  rohtak: 'Haryana',
  panipat: 'Haryana',
  karnal: 'Haryana',
  ambala: 'Haryana',
  bhiwani: 'Haryana',
  mahendragarh: 'Haryana',
  narnaul: 'Haryana',
  dharuhera: 'Haryana',
  bawal: 'Haryana',
  jaipur: 'Rajasthan',
  alwar: 'Rajasthan',
  bhiwadi: 'Rajasthan',
  jodhpur: 'Rajasthan',
  udaipur: 'Rajasthan',
  kota: 'Rajasthan',
  ajmer: 'Rajasthan',
  delhi: 'Delhi',
  'new delhi': 'Delhi',
  noida: 'Uttar Pradesh',
  ghaziabad: 'Uttar Pradesh',
  lucknow: 'Uttar Pradesh',
  kanpur: 'Uttar Pradesh',
  agra: 'Uttar Pradesh',
  varanasi: 'Uttar Pradesh',
  mumbai: 'Maharashtra',
  pune: 'Maharashtra',
  nagpur: 'Maharashtra',
  nashik: 'Maharashtra',
  bengaluru: 'Karnataka',
  bangalore: 'Karnataka',
  mysuru: 'Karnataka',
  hyderabad: 'Telangana',
  chennai: 'Tamil Nadu',
  coimbatore: 'Tamil Nadu',
  kolkata: 'West Bengal',
  ahmedabad: 'Gujarat',
  surat: 'Gujarat',
  vadodara: 'Gujarat',
  rajkot: 'Gujarat',
  chandigarh: 'Chandigarh',
  ludhiana: 'Punjab',
  amritsar: 'Punjab',
  bhopal: 'Madhya Pradesh',
  indore: 'Madhya Pradesh',
  patna: 'Bihar',
  ranchi: 'Jharkhand',
  dehradun: 'Uttarakhand',
  kochi: 'Kerala',
  thiruvananthapuram: 'Kerala',
  guwahati: 'Assam',
  bhubaneswar: 'Odisha',
};

const CITY_TO_DISTRICT_HINTS: Record<string, string> = {
  rewari: 'Rewari',
  dharuhera: 'Rewari',
  bawal: 'Rewari',
  kosli: 'Rewari',
  gurugram: 'Gurugram',
  sohna: 'Gurugram',
  manesar: 'Gurugram',
  faridabad: 'Faridabad',
  hisar: 'Hisar',
  rohtak: 'Rohtak',
  panipat: 'Panipat',
  karnal: 'Karnal',
  ambala: 'Ambala',
  bhiwani: 'Bhiwani',
  mahendragarh: 'Mahendragarh',
  narnaul: 'Mahendragarh',
  kanina: 'Mahendragarh',
  ateli: 'Mahendragarh',
  jaipur: 'Jaipur',
  alwar: 'Alwar',
  bhiwadi: 'Khairthal-Tijara',
  behror: 'Kotputli-Behror',
  jodhpur: 'Jodhpur',
  udaipur: 'Udaipur',
  kota: 'Kota',
  ajmer: 'Ajmer',
  delhi: 'New Delhi',
  noida: 'Gautam Buddha Nagar',
  ghaziabad: 'Ghaziabad',
  lucknow: 'Lucknow',
  kanpur: 'Kanpur Nagar',
  agra: 'Agra',
  varanasi: 'Varanasi',
  mumbai: 'Mumbai',
  pune: 'Pune',
  nagpur: 'Nagpur',
  nashik: 'Nashik',
  bengaluru: 'Bengaluru Urban',
  mysuru: 'Mysuru',
  hyderabad: 'Hyderabad',
  chennai: 'Chennai',
  coimbatore: 'Coimbatore',
  kolkata: 'Kolkata',
  ahmedabad: 'Ahmedabad',
  surat: 'Surat',
  vadodara: 'Vadodara',
  rajkot: 'Rajkot',
  chandigarh: 'Chandigarh',
  ludhiana: 'Ludhiana',
  amritsar: 'Amritsar',
  bhopal: 'Bhopal',
  indore: 'Indore',
  patna: 'Patna',
  ranchi: 'Ranchi',
  dehradun: 'Dehradun',
  kochi: 'Ernakulam',
  thiruvananthapuram: 'Thiruvananthapuram',
  guwahati: 'Kamrup Metropolitan',
  bhubaneswar: 'Khordha',
};

export function toTitleCase(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function normalizeStateName(raw?: string | null): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (STATE_ALIASES[lower]) return STATE_ALIASES[lower];
  const exact = INDIAN_STATES.find((s) => s.toLowerCase() === lower);
  if (exact) return exact;
  return toTitleCase(cleaned);
}

export function normalizeCityName(raw?: string | null): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (lower === 'gurgaon') return 'Gurugram';
  if (lower === 'bangalore') return 'Bengaluru';
  if (lower === 'new delhi') return 'Delhi';
  return toTitleCase(cleaned);
}

export function slugifyLocationPart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

export function buildServiceCityKey(state: string, city: string): string {
  const s = slugifyLocationPart(normalizeStateName(state) || DEFAULT_STATE);
  const c = slugifyLocationPart(normalizeCityName(city) || DEFAULT_CITY);
  return `${s || 'india'}_${c || 'unknown'}`;
}

export function inferStateCity(input: {
  state?: string | null;
  city?: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
}): { state: string; city: string } {
  let state = normalizeStateName(input.state);
  let city = normalizeCityName(input.city);
  const text = (input.address || '').toLowerCase();

  if (!state && text) {
    for (const s of INDIAN_STATES) {
      if (text.includes(s.toLowerCase())) {
        state = s;
        break;
      }
    }
    if (!state) {
      for (const [alias, canonical] of Object.entries(STATE_ALIASES)) {
        const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(text)) {
          state = canonical;
          break;
        }
      }
    }
  }

  if (!city && text) {
    for (const [hintCity, hintState] of Object.entries(CITY_TO_STATE_HINTS)) {
      const re = new RegExp(`\\b${hintCity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(text)) {
        city = normalizeCityName(hintCity);
        if (!state) state = hintState;
        break;
      }
    }
  }

  if (!state && city && CITY_TO_STATE_HINTS[city.toLowerCase()]) {
    state = CITY_TO_STATE_HINTS[city.toLowerCase()];
  }

  // Fallback for legacy Rewari coordinates without explicit state/city fields
  if (
    (!state || !city) &&
    typeof input.lat === 'number' &&
    typeof input.lng === 'number' &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng)
  ) {
    const distFromRewari = calcDistanceKm(
      { lat: input.lat, lng: input.lng } as GeoPoint,
      REWARI_DEFAULT_COORDS
    );
    if (distFromRewari <= 35) {
      if (!state) state = DEFAULT_STATE;
      if (!city) city = DEFAULT_CITY;
    }
  }

  return {
    state: state || DEFAULT_STATE,
    city: city || DEFAULT_CITY,
  };
}

export interface FullLocation {
  state: string;
  district: string;
  city: string;
  village: string;
}

const GENERIC_LOCALITY_TOKENS = new Set([
  'india',
  'haryana',
  'rajasthan',
  'delhi',
  'uttar pradesh',
  'punjab',
  'maharashtra',
  'gujarat',
  'karnataka',
  'tamil nadu',
  'telangana',
  'west bengal',
  'bihar',
  'odisha',
  'kerala',
  'madhya pradesh',
  'shop',
  'main',
  'near',
  'opp',
  'opposite',
  'road',
]);

export function normalizeDistrictName(raw?: string | null): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/\b(district|distt\.?|dist\.?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return toTitleCase(cleaned);
}

export function normalizeVillageName(raw?: string | null): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return toTitleCase(cleaned).slice(0, 80);
}

function extractVillageFromAddress(
  address?: string | null,
  landmark?: string | null,
  city?: string,
  state?: string,
  district?: string
): string {
  const ignore = new Set(
    [city, state, district]
      .filter(Boolean)
      .map((v) => v!.trim().toLowerCase())
  );

  const candidates: string[] = [];
  if (landmark && landmark.trim()) {
    candidates.push(landmark.trim());
  }
  if (address && address.trim()) {
    for (const part of address.split(/[,\n/|]+/)) {
      const cleaned = part.replace(/\b\d{6}\b/g, '').trim();
      if (cleaned) candidates.push(cleaned);
    }
  }

  for (const raw of candidates) {
    const lower = raw.toLowerCase();
    if (lower.length < 3) continue;
    if (/^\d+$/.test(lower)) continue;
    if (ignore.has(lower) || GENERIC_LOCALITY_TOKENS.has(lower)) continue;
    // Skip pure street-number tokens like "12" or "Shop 4"
    if (/^(shop|plot|house|h\.?no|flat)\s*\d+[a-z]?$/i.test(raw)) continue;
    return normalizeVillageName(raw.replace(/^near\s+/i, '').trim());
  }

  return city ? `${city} Central` : 'Central / Unspecified';
}

export function inferFullLocation(input: {
  state?: string | null;
  district?: string | null;
  city?: string | null;
  village?: string | null;
  address?: string | null;
  landmark?: string | null;
  lat?: number | null;
  lng?: number | null;
}): FullLocation {
  const base = inferStateCity({
    state: input.state,
    city: input.city,
    address: input.address,
    lat: input.lat,
    lng: input.lng,
  });

  let district = normalizeDistrictName(input.district);
  if (!district && base.city) {
    district = CITY_TO_DISTRICT_HINTS[base.city.toLowerCase()] || base.city;
  }
  if (!district) {
    district = base.city || DEFAULT_CITY;
  }

  let village = normalizeVillageName(input.village);
  if (!village) {
    village = extractVillageFromAddress(
      input.address,
      input.landmark,
      base.city,
      base.state,
      district
    );
  }

  return {
    state: base.state,
    district,
    city: base.city,
    village: village || 'Central / Unspecified',
  };
}

export function normalizePincode(raw?: string | null): string {
  return (raw || '').replace(/\D/g, '').slice(0, 6);
}

export function extractPincodeFromText(text?: string | null): string {
  if (!text) return '';
  const match = text.match(/\b([1-9]\d{5})\b/);
  return match ? match[1] : '';
}

export interface ReverseGeocodedRegion {
  address: string;
  state: string;
  district?: string;
  city: string;
  village?: string;
  pincode?: string;
  streetNumber?: string;
}

export async function reverseGeocodeWithRegion(
  lat: number,
  lng: number
): Promise<ReverseGeocodedRegion> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) {
      return { address: '', state: '', district: '', city: '', village: '', pincode: '', streetNumber: '' };
    }
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        house_number?: string;
        road?: string;
        postcode?: string;
        city?: string;
        town?: string;
        village?: string;
        suburb?: string;
        neighbourhood?: string;
        hamlet?: string;
        locality?: string;
        municipality?: string;
        county?: string;
        state_district?: string;
        state?: string;
      };
    };
    const a = data.address || {};
    const rawCity =
      a.city || a.town || a.village || a.municipality || a.state_district || a.county || '';
    const rawDistrict = a.state_district || a.county || '';
    const rawVillage = a.village || a.hamlet || a.suburb || a.neighbourhood || a.locality || '';
    const pincode = normalizePincode(a.postcode) || extractPincodeFromText(data.display_name);
    const streetNumber = [a.house_number, a.road].filter(Boolean).join(', ').trim();
    const full = inferFullLocation({
      state: a.state,
      district: rawDistrict,
      city: rawCity,
      village: rawVillage,
      address: data.display_name,
      lat,
      lng,
    });
    return {
      address: data.display_name || '',
      state: full.state,
      district: full.district,
      city: full.city,
      village: full.village,
      pincode,
      streetNumber,
    };
  } catch {
    const full = inferFullLocation({ lat, lng });
    return {
      address: '',
      state: full.state,
      district: full.district,
      city: full.city,
      village: full.village,
      pincode: '',
      streetNumber: '',
    };
  }
}

export interface BoundaryPoint {
  lat: number;
  lng: number;
}

export interface BoundaryBBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface FetchedCityBoundary {
  boundaryStatus: 'AUTO_BOUNDARY' | 'PINCODE_FALLBACK';
  boundaryPoints: BoundaryPoint[];
  bbox?: BoundaryBBox;
}

function simplifyRingCoords(ring: number[][], maxPoints = 96): BoundaryPoint[] {
  const valid: BoundaryPoint[] = [];
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    valid.push({
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
    });
  }
  if (valid.length < 3) return [];
  if (valid.length <= maxPoints) return valid;

  const step = Math.ceil(valid.length / maxPoints);
  const out: BoundaryPoint[] = [];
  for (let i = 0; i < valid.length; i += step) {
    out.push(valid[i]);
  }
  if (out.length > maxPoints) {
    return out.slice(0, maxPoints);
  }
  return out;
}

function computeBBox(points: BoundaryPoint[]): BoundaryBBox | undefined {
  if (points.length < 3) return undefined;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  return {
    minLat: Number(minLat.toFixed(5)),
    maxLat: Number(maxLat.toFixed(5)),
    minLng: Number(minLng.toFixed(5)),
    maxLng: Number(maxLng.toFixed(5)),
  };
}

/**
 * Fetches an official city administrative boundary polygon from OpenStreetMap Nominatim.
 * Converts nested GeoJSON arrays into flat `{ lat, lng }[]` points safe for Firestore storage.
 */
export async function fetchCityBoundaryFromNominatim(params: {
  city: string;
  state: string;
  district?: string;
}): Promise<FetchedCityBoundary> {
  const city = normalizeCityName(params.city);
  const state = normalizeStateName(params.state);
  const district = normalizeDistrictName(params.district);
  if (!city) {
    return { boundaryStatus: 'PINCODE_FALLBACK', boundaryPoints: [] };
  }

  const queries = [
    [city, district && district.toLowerCase() !== city.toLowerCase() ? district : '', state, 'India']
      .filter(Boolean)
      .join(', '),
    [city, state, 'India'].filter(Boolean).join(', '),
  ];

  for (const q of queries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&polygon_geojson=1&limit=4&countrycodes=in`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const results = (await res.json()) as Array<{
        geojson?: { type?: string; coordinates?: unknown };
      }>;
      if (!Array.isArray(results)) continue;

      for (const item of results) {
        const gj = item.geojson;
        if (!gj || !gj.type || !gj.coordinates) continue;

        let chosenRing: number[][] | null = null;
        if (gj.type === 'Polygon' && Array.isArray(gj.coordinates)) {
          const outer = gj.coordinates[0];
          if (Array.isArray(outer) && outer.length >= 4) {
            chosenRing = outer as number[][];
          }
        } else if (gj.type === 'MultiPolygon' && Array.isArray(gj.coordinates)) {
          let bestLen = 0;
          for (const poly of gj.coordinates) {
            if (Array.isArray(poly) && Array.isArray(poly[0]) && poly[0].length > bestLen) {
              bestLen = poly[0].length;
              chosenRing = poly[0] as number[][];
            }
          }
        }

        if (chosenRing) {
          const simplified = simplifyRingCoords(chosenRing, 96);
          if (simplified.length >= 3) {
            return {
              boundaryStatus: 'AUTO_BOUNDARY',
              boundaryPoints: simplified,
              bbox: computeBBox(simplified),
            };
          }
        }
      }
    } catch {
      // Try next query or fall back to pincode list
    }
  }

  return { boundaryStatus: 'PINCODE_FALLBACK', boundaryPoints: [] };
}

export function isPointInPolygon(
  lat: number,
  lng: number,
  ring: BoundaryPoint[],
  bbox?: BoundaryBBox
): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || ring.length < 3) return false;
  if (bbox) {
    if (lat < bbox.minLat || lat > bbox.maxLat || lng < bbox.minLng || lng > bbox.maxLng) {
      return false;
    }
  }
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].lng;
    const yi = ring[i].lat;
    const xj = ring[j].lng;
    const yj = ring[j].lat;
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInServiceCity(params: {
  lat: number;
  lng: number;
  pincode?: string | null;
  serviceCity: {
    boundaryStatus?: 'AUTO_BOUNDARY' | 'PINCODE_FALLBACK';
    boundaryPoints?: BoundaryPoint[];
    bbox?: BoundaryBBox;
    pincodes?: string[];
  };
}): boolean {
  const { lat, lng, serviceCity } = params;
  const cleanPin = normalizePincode(params.pincode);
  const pts = serviceCity.boundaryPoints;
  if (pts && pts.length >= 3 && serviceCity.boundaryStatus !== 'PINCODE_FALLBACK') {
    return isPointInPolygon(lat, lng, pts, serviceCity.bbox);
  }
  const pins = (serviceCity.pincodes || []).map((p) => normalizePincode(p)).filter(Boolean);
  if (pins.length > 0) {
    return Boolean(cleanPin && pins.includes(cleanPin));
  }
  return false;
}

export const RIDER_OUT_OF_ZONE_MESSAGE =
  'Aap zone se bahar hain. Please come to zone — aap zone ke andar aayein tabhi ID ON hogi aur orders aayenge.';

export interface RiderZoneCityRef {
  key: string;
  state: string;
  city: string;
  isActive?: boolean;
  isServiceActive: boolean;
  boundaryStatus?: 'AUTO_BOUNDARY' | 'PINCODE_FALLBACK';
  boundaryPoints?: BoundaryPoint[];
  bbox?: BoundaryBBox;
  pincodes?: string[];
}

export interface RiderZoneCheckResult {
  inZone: boolean;
  status:
    | 'IN_ZONE'
    | 'OUT_OF_ZONE'
    | 'CITY_INACTIVE'
    | 'CITY_NOT_CONFIGURED'
    | 'NO_BOUNDARY'
    | 'LOADING_OR_EMPTY';
  needsPincode: boolean;
  assignedCity?: RiderZoneCityRef;
}

/**
 * Evaluates whether a rider's GPS coordinates (or pincode fallback) fall inside
 * their assigned city's active service boundary.
 */
export function evaluateRiderZoneStatus(params: {
  rider: {
    state?: string | null;
    city?: string | null;
    area?: string | null;
    pincode?: string | null;
    lat?: number | null;
    lng?: number | null;
  };
  serviceCities: RiderZoneCityRef[];
  lat: number;
  lng: number;
  pincode?: string | null;
}): RiderZoneCheckResult {
  const { rider, serviceCities, lat, lng } = params;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { inZone: false, status: 'OUT_OF_ZONE', needsPincode: false };
  }
  if (!serviceCities || serviceCities.length === 0) {
    return { inZone: true, status: 'LOADING_OR_EMPTY', needsPincode: false };
  }

  const inferred = inferStateCity({
    state: rider.state,
    city: rider.city,
    address: rider.area,
    lat: rider.lat,
    lng: rider.lng,
  });
  const targetKey = buildServiceCityKey(inferred.state, inferred.city);
  const assignedCity =
    serviceCities.find((sc) => sc.key === targetKey) ||
    serviceCities.find(
      (sc) =>
        normalizeCityName(sc.city).toLowerCase() === inferred.city.toLowerCase() &&
        normalizeStateName(sc.state).toLowerCase() === inferred.state.toLowerCase()
    );

  if (!assignedCity) {
    return { inZone: false, status: 'CITY_NOT_CONFIGURED', needsPincode: false };
  }

  const isActive = assignedCity.isActive ?? assignedCity.isServiceActive;
  if (!isActive) {
    return { inZone: false, status: 'CITY_INACTIVE', needsPincode: false, assignedCity };
  }

  const hasPolygon = Boolean(
    assignedCity.boundaryPoints &&
      assignedCity.boundaryPoints.length >= 3 &&
      assignedCity.boundaryStatus !== 'PINCODE_FALLBACK'
  );
  const cleanPins = (assignedCity.pincodes || [])
    .map((p) => normalizePincode(p))
    .filter(Boolean);
  const hasPincodes = cleanPins.length > 0;

  if (hasPolygon) {
    const inside = isPointInServiceCity({
      lat,
      lng,
      serviceCity: assignedCity,
    });
    return {
      inZone: inside,
      status: inside ? 'IN_ZONE' : 'OUT_OF_ZONE',
      needsPincode: false,
      assignedCity,
    };
  }

  if (hasPincodes) {
    const cleanPin = normalizePincode(params.pincode ?? rider.pincode);
    if (!cleanPin) {
      return {
        inZone: false,
        status: 'OUT_OF_ZONE',
        needsPincode: true,
        assignedCity,
      };
    }
    const inside = isPointInServiceCity({
      lat,
      lng,
      pincode: cleanPin,
      serviceCity: assignedCity,
    });
    return {
      inZone: inside,
      status: inside ? 'IN_ZONE' : 'OUT_OF_ZONE',
      needsPincode: false,
      assignedCity,
    };
  }

  return { inZone: true, status: 'NO_BOUNDARY', needsPincode: false, assignedCity };
}

export interface CityAvailabilityResult {
  key: string;
  state: string;
  city: string;
  approvedShops: number;
  approvedRiders: number;
  isServiceActive: boolean; // Admin manual toggle (defaults to false for newly discovered cities)
  isLive: boolean;
  reason: 'LIVE' | 'PAUSED_BY_ADMIN' | 'MISSING_BOTH' | 'MISSING_SHOPS' | 'MISSING_RIDERS';
}

export function evaluateCityAvailability(params: {
  state: string;
  city: string;
  approvedShops: number;
  approvedRiders: number;
  adminServiceActive?: boolean;
}): CityAvailabilityResult {
  const state = normalizeStateName(params.state) || DEFAULT_STATE;
  const city = normalizeCityName(params.city) || DEFAULT_CITY;
  const key = buildServiceCityKey(state, city);
  const isServiceActive = params.adminServiceActive !== false;
  const shopsOk = params.approvedShops >= 1;
  const ridersOk = params.approvedRiders >= 1;

  let reason: CityAvailabilityResult['reason'] = 'LIVE';
  if (!isServiceActive) {
    reason = 'PAUSED_BY_ADMIN';
  } else if (!shopsOk && !ridersOk) {
    reason = 'MISSING_BOTH';
  } else if (!shopsOk) {
    reason = 'MISSING_SHOPS';
  } else if (!ridersOk) {
    reason = 'MISSING_RIDERS';
  }

  return {
    key,
    state,
    city,
    approvedShops: params.approvedShops,
    approvedRiders: params.approvedRiders,
    isServiceActive,
    isLive: isServiceActive && shopsOk && ridersOk,
    reason,
  };
}
