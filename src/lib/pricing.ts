import type { VehicleType } from '../types/logoba';

export interface PricingQuote {
  distanceKm: number;
  durationMin: number;
  baseFeeFcfa: number;
  distanceFeeFcfa: number;
  weightSurchargeFcfa: number;
  zoneSurchargeFcfa: number;
  totalFcfa: number;
}

const VEHICLE_RATES: Record<VehicleType, { base: number; perKm: number; avgKmh: number }> = {
  moto: { base: 300, perKm: 150, avgKmh: 28 },
  tricycle: { base: 500, perKm: 200, avgKmh: 22 },
  car: { base: 800, perKm: 300, avgKmh: 26 },
};

const DELIVERY_BASE_FEE = 400;
const DELIVERY_PER_KM = 175;

/** Great-circle Haversine estimate used as offline fallback when Routes API is unavailable */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Multiply by 1.25 urban road winding factor
  return Math.max(0.5, Number((R * c * 1.25).toFixed(1)));
}

function roundTo50(value: number): number {
  return Math.round(value / 50) * 50;
}

export function calculateRideQuote(
  distanceKm: number,
  durationMin: number,
  vehicle: VehicleType,
  isPeriurban = false,
): PricingQuote {
  const rate = VEHICLE_RATES[vehicle];
  const dist = Math.max(0.5, distanceKm);
  const distanceFeeFcfa = roundTo50(dist * rate.perKm);
  const zoneSurchargeFcfa = isPeriurban || dist > 12 ? 300 : 0;
  const totalFcfa = roundTo50(rate.base + distanceFeeFcfa + zoneSurchargeFcfa);
  return {
    distanceKm: Number(dist.toFixed(1)),
    durationMin: Math.max(2, Math.round(durationMin || (dist / rate.avgKmh) * 60)),
    baseFeeFcfa: rate.base,
    distanceFeeFcfa,
    weightSurchargeFcfa: 0,
    zoneSurchargeFcfa,
    totalFcfa,
  };
}

export function calculateDeliveryQuote(
  distanceKm: number,
  durationMin: number,
  weightKg = 2,
  isPeriurban = false,
): PricingQuote {
  const dist = Math.max(0.5, distanceKm);
  const distanceFeeFcfa = roundTo50(dist * DELIVERY_PER_KM);
  const weightSurchargeFcfa = weightKg > 5 ? roundTo50((weightKg - 5) * 100) : 0;
  const zoneSurchargeFcfa = isPeriurban || dist > 12 ? 350 : 0;
  const totalFcfa = roundTo50(DELIVERY_BASE_FEE + distanceFeeFcfa + weightSurchargeFcfa + zoneSurchargeFcfa);
  return {
    distanceKm: Number(dist.toFixed(1)),
    durationMin: Math.max(4, Math.round(durationMin || (dist / 24) * 60)),
    baseFeeFcfa: DELIVERY_BASE_FEE,
    distanceFeeFcfa,
    weightSurchargeFcfa,
    zoneSurchargeFcfa,
    totalFcfa,
  };
}
