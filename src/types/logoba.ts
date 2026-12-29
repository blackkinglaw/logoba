export type UserRole = 'client' | 'merchant' | 'driver';
export type KycStatus = 'draft' | 'pending_review' | 'verified' | 'rejected';
export type AppLanguage = 'fr' | 'en';
export type BusinessCategory = 'boutique' | 'atelier' | 'pepiniere' | 'services' | 'grossiste';
export type VehicleType = 'moto' | 'tricycle' | 'car';
export type PaymentMethod = 'orange_money' | 'wave' | 'mtn_momo' | 'cash_on_delivery' | 'wallet';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid';

export type OrderStatus =
  | 'pending'
  | 'accepted_merchant'
  | 'ready_pickup'
  | 'assigned'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export type RideStatus =
  | 'requested'
  | 'accepted'
  | 'arriving'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface GeoPointLite {
  lat: number;
  lng: number;
  label: string;
  landmark?: string;
}

export interface LogobaUser {
  uid: string;
  displayName: string;
  role: UserRole;
  kycStatus: KycStatus;
  language: AppLanguage;
  district?: string;
  landmark?: string;
  photoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateContact {
  uid: string;
  email: string;
  phone?: string;
  phoneMasked?: string;
  updatedAt?: unknown;
}

export interface KycProfile {
  uid: string;
  role: UserRole;
  status: KycStatus;
  fullName: string;
  phone?: string;
  district?: string;
  landmark?: string;
  idDocumentNumber?: string;
  businessName?: string;
  businessCategory?: string;
  rccmIfu?: string;
  shopLat?: number;
  shopLng?: number;
  vehicleType?: VehicleType | '';
  vehiclePlate?: string;
  driverLicenseNumber?: string;
  attachmentSummary?: string;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Merchant {
  id: string;
  ownerId: string;
  name: string;
  category: BusinessCategory;
  description?: string;
  district: string;
  landmark?: string;
  lat: number;
  lng: number;
  imageKey?: string;
  wholesaleAvailable?: boolean;
  isOpen: boolean;
  rating?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  merchantId: string;
  ownerId: string;
  merchantName: string;
  name: string;
  category: BusinessCategory;
  description?: string;
  unit: string;
  allowFractional?: boolean;
  retailPriceFcfa: number;
  wholesalePriceFcfa?: number;
  wholesaleMinQty?: number;
  stockQty: number;
  imageKey?: string;
  imageUrl?: string;
  isAvailable: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  clientId: string;
  merchantId?: string;
  merchantOwnerId?: string;
  driverId?: string;
  orderType: 'commerce' | 'parcel';
  status: OrderStatus;
  itemSummary: string;
  quantity?: number;
  unit?: string;
  pickupLabel: string;
  pickupLandmark?: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLabel: string;
  dropoffLandmark?: string;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  durationMin?: number;
  itemsSubtotalFcfa?: number;
  deliveryFeeFcfa: number;
  totalFcfa: number;
  weightKg?: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef?: string;
  deliveryOtp?: string;
  clientPhoneMasked?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Ride {
  id: string;
  clientId: string;
  driverId?: string;
  vehicleType: VehicleType;
  status: RideStatus;
  pickupLabel: string;
  pickupLandmark?: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLabel: string;
  dropoffLandmark?: string;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  durationMin: number;
  fareFcfa: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef?: string;
  clientPhoneMasked?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrackingPoint {
  id: string;
  missionType: 'order' | 'ride';
  missionId: string;
  driverId: string;
  clientId: string;
  lat: number;
  lng: number;
  heading?: number;
  updatedAt?: unknown;
}

export interface LogobaNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'order' | 'ride' | 'kyc' | 'system';
  isRead: boolean;
  createdAt?: unknown;
}

export interface MissionRating {
  id: string;
  missionType: 'order' | 'ride';
  missionId: string;
  fromUserId: string;
  targetUserId?: string;
  score: number;
  comment?: string;
  createdAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

/** Mask phone numbers outside active missions, e.g. +226 70 12 34 56 -> +226 70 •• •• 56 */
export function maskPhoneNumber(raw?: string): string {
  if (!raw) return '+226 •• •• •• ••';
  const cleaned = raw.trim();
  if (cleaned.length <= 4) return '••••';
  const prefix = cleaned.slice(0, Math.min(7, cleaned.length - 2));
  const suffix = cleaned.slice(-2);
  return `${prefix} •• •• ${suffix}`;
}

export function clampStr(val: string | undefined, maxLen: number): string {
  if (!val) return '';
  return val.trim().slice(0, maxLen);
}
