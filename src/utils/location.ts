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

export interface ReverseGeocodedRegion {
  address: string;
  state: string;
  city: string;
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
    if (!res.ok) return { address: '', state: '', city: '' };
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        county?: string;
        state_district?: string;
        state?: string;
      };
    };
    const a = data.address || {};
    const rawCity =
      a.city || a.town || a.village || a.municipality || a.state_district || a.county || '';
    const inferred = inferStateCity({
      state: a.state,
      city: rawCity,
      address: data.display_name,
      lat,
      lng,
    });
    return {
      address: data.display_name || '',
      state: inferred.state,
      city: inferred.city,
    };
  } catch {
    const inferred = inferStateCity({ lat, lng });
    return {
      address: '',
      state: inferred.state,
      city: inferred.city,
    };
  }
}

export interface CityAvailabilityResult {
  key: string;
  state: string;
  city: string;
  approvedShops: number;
  approvedRiders: number;
  isServiceActive: boolean; // Admin manual toggle (defaults to true)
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
