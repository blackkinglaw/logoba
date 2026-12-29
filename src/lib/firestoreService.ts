import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampStr,
  maskPhoneNumber,
  type AppLanguage,
  type BusinessCategory,
  type KycProfile,
  type KycStatus,
  type LogobaNotification,
  type LogobaUser,
  type Merchant,
  type MissionRating,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type Product,
  type Ride,
  type RideStatus,
  type UserRole,
  type VehicleType,
} from '../types/logoba';

function safeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function fetchUserProfile(uid: string): Promise<LogobaUser | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as LogobaUser) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchKycProfile(uid: string): Promise<KycProfile | null> {
  const path = `kyc_profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'kyc_profiles', uid));
    return snap.exists() ? (snap.data() as KycProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserAndPrivateContact(params: {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  language: AppLanguage;
  phone?: string;
  district?: string;
  landmark?: string;
  existingUser?: LogobaUser | null;
}): Promise<LogobaUser> {
  const { uid, displayName, email, photoUrl, role, language, phone, district, landmark, existingUser } = params;
  const userRef = doc(db, 'users', uid);
  const contactRef = doc(db, 'users', uid, 'private', 'contact');
  const safeName = clampStr(displayName || 'Utilisateur Logoba', 80);

  try {
    const batch = writeBatch(db);
    if (!existingUser) {
      batch.set(userRef, {
        uid,
        displayName: safeName,
        role,
        kycStatus: 'draft' as KycStatus,
        language,
        district: clampStr(district, 120),
        landmark: clampStr(landmark, 160),
        photoUrl: clampStr(photoUrl, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        displayName: safeName,
        role,
        language,
        district: clampStr(district ?? existingUser.district, 120),
        landmark: clampStr(landmark ?? existingUser.landmark, 160),
        updatedAt: serverTimestamp(),
      });
    }

    const contactSnap = await getDoc(contactRef);
    const contactPayload = {
      uid,
      email: clampStr(email, 160),
      phone: clampStr(phone, 32),
      phoneMasked: maskPhoneNumber(phone),
      updatedAt: serverTimestamp(),
    };
    if (!contactSnap.exists()) {
      batch.set(contactRef, contactPayload);
    } else {
      batch.update(contactRef, {
        email: contactPayload.email,
        phone: contactPayload.phone,
        phoneMasked: contactPayload.phoneMasked,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      uid,
      displayName: safeName,
      role,
      kycStatus: existingUser?.kycStatus ?? 'draft',
      language,
      district: clampStr(district ?? existingUser?.district, 120),
      landmark: clampStr(landmark ?? existingUser?.landmark, 160),
      photoUrl: clampStr(photoUrl ?? existingUser?.photoUrl, 500),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserRole(uid: string, role: UserRole): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserLanguage(uid: string, language: AppLanguage): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      language,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveKycSubmission(params: {
  uid: string;
  role: UserRole;
  submitForReview: boolean;
  email: string;
  fullName: string;
  phone: string;
  district: string;
  landmark: string;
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
  existingKyc?: KycProfile | null;
  existingUser?: LogobaUser | null;
}): Promise<KycStatus> {
  const targetStatus: KycStatus = params.submitForReview ? 'pending_review' : 'draft';
  const kycRef = doc(db, 'kyc_profiles', params.uid);
  const userRef = doc(db, 'users', params.uid);
  const contactRef = doc(db, 'users', params.uid, 'private', 'contact');

  try {
    const batch = writeBatch(db);
    const kycData: Record<string, unknown> = {
      uid: params.uid,
      role: params.role,
      status: targetStatus,
      fullName: clampStr(params.fullName, 100),
      phone: clampStr(params.phone, 32),
      district: clampStr(params.district, 120),
      landmark: clampStr(params.landmark, 160),
      idDocumentNumber: clampStr(params.idDocumentNumber, 64),
      businessName: clampStr(params.businessName, 100),
      businessCategory: clampStr(params.businessCategory, 60),
      rccmIfu: clampStr(params.rccmIfu, 64),
      vehicleType: params.vehicleType ?? '',
      vehiclePlate: clampStr(params.vehiclePlate, 32),
      driverLicenseNumber: clampStr(params.driverLicenseNumber, 64),
      attachmentSummary: clampStr(params.attachmentSummary, 400),
      updatedAt: serverTimestamp(),
    };
    if (typeof params.shopLat === 'number' && typeof params.shopLng === 'number') {
      kycData.shopLat = params.shopLat;
      kycData.shopLng = params.shopLng;
    }

    if (!params.existingKyc) {
      batch.set(kycRef, {
        ...kycData,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(kycRef, kycData);
    }

    const userUpdates: Record<string, unknown> = {
      role: params.role,
      district: clampStr(params.district, 120),
      landmark: clampStr(params.landmark, 160),
      updatedAt: serverTimestamp(),
    };
    if (
      params.submitForReview &&
      (!params.existingUser || params.existingUser.kycStatus === 'draft' || params.existingUser.kycStatus === 'rejected')
    ) {
      userUpdates.kycStatus = 'pending_review';
    }
    batch.update(userRef, userUpdates);

    const contactSnap = await getDoc(contactRef);
    const contactData = {
      uid: params.uid,
      email: clampStr(params.email, 160),
      phone: clampStr(params.phone, 32),
      phoneMasked: maskPhoneNumber(params.phone),
      updatedAt: serverTimestamp(),
    };
    if (contactSnap.exists()) {
      batch.update(contactRef, {
        email: contactData.email,
        phone: contactData.phone,
        phoneMasked: contactData.phoneMasked,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(contactRef, contactData);
    }

    await batch.commit();
    return targetStatus;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `kyc_profiles/${params.uid}`);
  }
}

export async function listMerchants(maxItems = 30): Promise<Merchant[]> {
  try {
    const q = query(collection(db, 'merchants'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Merchant, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'merchants');
  }
}

export async function listProducts(maxItems = 40): Promise<Product[]> {
  try {
    const q = query(collection(db, 'products'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function createMerchant(params: {
  ownerId: string;
  name: string;
  category: BusinessCategory;
  description: string;
  district: string;
  landmark: string;
  lat: number;
  lng: number;
  wholesaleAvailable: boolean;
}): Promise<string> {
  const id = safeId('m');
  try {
    await setDoc(doc(db, 'merchants', id), {
      ownerId: params.ownerId,
      name: clampStr(params.name, 80),
      category: params.category,
      description: clampStr(params.description, 300),
      district: clampStr(params.district, 100),
      landmark: clampStr(params.landmark, 160),
      lat: params.lat,
      lng: params.lng,
      imageKey: params.category,
      wholesaleAvailable: params.wholesaleAvailable,
      isOpen: true,
      rating: 4.8,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `merchants/${id}`);
  }
}

export async function createProduct(params: {
  merchantId: string;
  ownerId: string;
  merchantName: string;
  name: string;
  category: BusinessCategory;
  description: string;
  unit: string;
  allowFractional: boolean;
  retailPriceFcfa: number;
  wholesalePriceFcfa?: number;
  wholesaleMinQty?: number;
  stockQty: number;
  imageUrl?: string;
}): Promise<string> {
  const id = safeId('p');
  try {
    const payload: Record<string, unknown> = {
      merchantId: params.merchantId,
      ownerId: params.ownerId,
      merchantName: clampStr(params.merchantName, 80),
      name: clampStr(params.name, 100),
      category: params.category,
      description: clampStr(params.description, 280),
      unit: clampStr(params.unit, 24),
      allowFractional: params.allowFractional,
      retailPriceFcfa: Math.max(0, Number(params.retailPriceFcfa)),
      stockQty: Math.max(0, Number(params.stockQty)),
      imageKey: params.category,
      isAvailable: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const cleanedUrl = (params.imageUrl ?? '').trim();
    if (
      cleanedUrl &&
      cleanedUrl.length <= 120000 &&
      (cleanedUrl.startsWith('https://') ||
        cleanedUrl.startsWith('data:image/jpeg;base64,') ||
        cleanedUrl.startsWith('data:image/webp;base64,'))
    ) {
      payload.imageUrl = cleanedUrl;
    }
    if (typeof params.wholesalePriceFcfa === 'number' && params.wholesalePriceFcfa > 0) {
      payload.wholesalePriceFcfa = params.wholesalePriceFcfa;
    }
    if (typeof params.wholesaleMinQty === 'number' && params.wholesaleMinQty > 0) {
      payload.wholesaleMinQty = params.wholesaleMinQty;
    }
    await setDoc(doc(db, 'products', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${id}`);
  }
}

export async function updateProductImage(productId: string, imageUrl: string): Promise<void> {
  const cleanedUrl = imageUrl.trim();
  const safeVal =
    cleanedUrl.length <= 120000 &&
    (cleanedUrl === '' ||
      cleanedUrl.startsWith('https://') ||
      cleanedUrl.startsWith('data:image/jpeg;base64,') ||
      cleanedUrl.startsWith('data:image/webp;base64,'))
      ? cleanedUrl
      : '';
  try {
    await updateDoc(doc(db, 'products', productId), {
      imageUrl: safeVal,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

/** Explicit user-triggered seed of <= 9 compact Burkina Faso sample catalog records */
export async function seedSampleMarketplace(ownerId: string): Promise<void> {
  const merchantSpecs: Array<{
    id: string;
    name: string;
    category: BusinessCategory;
    description: string;
    district: string;
    landmark: string;
    lat: number;
    lng: number;
    wholesaleAvailable: boolean;
  }> = [
    {
      id: safeId('m_nur'),
      name: 'Pépinière du Faso',
      category: 'pepiniere',
      description: 'Plans de manguiers greffés, bougainvilliers et herbes aromatiques pour jardins et vergers.',
      district: 'Ouaga 2000',
      landmark: 'Près de l’échangeur de Ouaga 2000',
      lat: 12.3135,
      lng: -1.5012,
      wholesaleAvailable: true,
    },
    {
      id: safeId('m_btq'),
      name: 'Maison Dan Fani & Karité',
      category: 'boutique',
      description: 'Pagnes tissés locaux, beurre de karité pur, bissap rouge et fonio conditionné.',
      district: 'Koulouba',
      landmark: 'Carrefour Avenue Kwamé Nkrumah',
      lat: 12.3638,
      lng: -1.5112,
      wholesaleAvailable: true,
    },
    {
      id: safeId('m_atl'),
      name: 'Atelier des Artisans',
      category: 'atelier',
      description: 'Maroquinerie en cuir du Burkina, sandales cousues main et accessoires sur mesure.',
      district: 'Gounghin',
      landmark: 'Face au grand marché de Gounghin',
      lat: 12.3719,
      lng: -1.5476,
      wholesaleAvailable: false,
    },
  ];

  try {
    const batch = writeBatch(db);
    for (const m of merchantSpecs) {
      batch.set(doc(db, 'merchants', m.id), {
        ownerId,
        name: m.name,
        category: m.category,
        description: m.description,
        district: m.district,
        landmark: m.landmark,
        lat: m.lat,
        lng: m.lng,
        imageKey: m.category,
        wholesaleAvailable: m.wholesaleAvailable,
        isOpen: true,
        rating: 4.9,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const products = [
      {
        merchant: merchantSpecs[0],
        name: 'Manguier greffé (Kent)',
        description: 'Plant vigoureux en pot prêt à repiquer.',
        unit: 'plant',
        allowFractional: false,
        retailPriceFcfa: 2500,
        wholesalePriceFcfa: 1800,
        wholesaleMinQty: 10,
        stockQty: 85,
      },
      {
        merchant: merchantSpecs[0],
        name: 'Terreau enrichi local',
        description: 'Mélange organique pour pépinière et potager.',
        unit: 'sac 10kg',
        allowFractional: true,
        retailPriceFcfa: 3500,
        wholesalePriceFcfa: 2750,
        wholesaleMinQty: 5,
        stockQty: 40,
      },
      {
        merchant: merchantSpecs[1],
        name: 'Pagne Faso Dan Fani (3 bandes)',
        description: 'Coton filé et tissé au Burkina Faso.',
        unit: 'pièce',
        allowFractional: false,
        retailPriceFcfa: 12500,
        wholesalePriceFcfa: 9800,
        wholesaleMinQty: 6,
        stockQty: 32,
      },
      {
        merchant: merchantSpecs[1],
        name: 'Beurre de karité brut',
        description: 'Extraction artisanale non raffinée, idéal cosmétique.',
        unit: 'kg',
        allowFractional: true,
        retailPriceFcfa: 3000,
        wholesalePriceFcfa: 2200,
        wholesaleMinQty: 10,
        stockQty: 60,
      },
      {
        merchant: merchantSpecs[2],
        name: 'Sac besace en cuir tanné',
        description: 'Fait main à Gounghin avec coutures renforcées.',
        unit: 'unité',
        allowFractional: false,
        retailPriceFcfa: 18500,
        stockQty: 14,
      },
    ];

    for (const p of products) {
      batch.set(doc(db, 'products', safeId('p')), {
        merchantId: p.merchant.id,
        ownerId,
        merchantName: p.merchant.name,
        name: p.name,
        category: p.merchant.category,
        description: p.description,
        unit: p.unit,
        allowFractional: p.allowFractional,
        retailPriceFcfa: p.retailPriceFcfa,
        ...(p.wholesalePriceFcfa ? { wholesalePriceFcfa: p.wholesalePriceFcfa, wholesaleMinQty: p.wholesaleMinQty } : {}),
        stockQty: p.stockQty,
        imageKey: p.merchant.category,
        isAvailable: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'merchants/seed');
  }
}

export async function createOrderRecord(params: {
  clientId: string;
  merchantId?: string;
  merchantOwnerId?: string;
  orderType: 'commerce' | 'parcel';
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
  durationMin: number;
  itemsSubtotalFcfa: number;
  deliveryFeeFcfa: number;
  totalFcfa: number;
  weightKg?: number;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  deliveryOtp?: string;
  phone?: string;
}): Promise<string> {
  const id = safeId('ord');
  const otp = params.deliveryOtp || String(Math.floor(1000 + Math.random() * 9000));
  try {
    await setDoc(doc(db, 'orders', id), {
      clientId: params.clientId,
      merchantId: params.merchantId ?? '',
      merchantOwnerId: params.merchantOwnerId ?? '',
      driverId: '',
      orderType: params.orderType,
      status: 'pending' as OrderStatus,
      itemSummary: clampStr(params.itemSummary, 200),
      quantity: params.quantity ?? 1,
      unit: clampStr(params.unit ?? 'unité', 24),
      pickupLabel: clampStr(params.pickupLabel, 140),
      pickupLandmark: clampStr(params.pickupLandmark, 140),
      pickupLat: params.pickupLat,
      pickupLng: params.pickupLng,
      dropoffLabel: clampStr(params.dropoffLabel, 140),
      dropoffLandmark: clampStr(params.dropoffLandmark, 140),
      dropoffLat: params.dropoffLat,
      dropoffLng: params.dropoffLng,
      distanceKm: params.distanceKm,
      durationMin: params.durationMin,
      itemsSubtotalFcfa: params.itemsSubtotalFcfa,
      deliveryFeeFcfa: params.deliveryFeeFcfa,
      totalFcfa: params.totalFcfa,
      weightKg: params.weightKg ?? 1,
      paymentMethod: params.paymentMethod,
      paymentStatus: (params.paymentMethod === 'cash_on_delivery' ? 'unpaid' : 'pending') as PaymentStatus,
      paymentRef: clampStr(params.paymentRef, 64),
      deliveryOtp: clampStr(otp, 6),
      clientPhoneMasked: maskPhoneNumber(params.phone),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${id}`);
  }
}

export async function createRideRecord(params: {
  clientId: string;
  vehicleType: VehicleType;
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
  paymentRef?: string;
  phone?: string;
}): Promise<string> {
  const id = safeId('ride');
  try {
    await setDoc(doc(db, 'rides', id), {
      clientId: params.clientId,
      driverId: '',
      vehicleType: params.vehicleType,
      status: 'requested' as RideStatus,
      pickupLabel: clampStr(params.pickupLabel, 140),
      pickupLandmark: clampStr(params.pickupLandmark, 140),
      pickupLat: params.pickupLat,
      pickupLng: params.pickupLng,
      dropoffLabel: clampStr(params.dropoffLabel, 140),
      dropoffLandmark: clampStr(params.dropoffLandmark, 140),
      dropoffLat: params.dropoffLat,
      dropoffLng: params.dropoffLng,
      distanceKm: params.distanceKm,
      durationMin: params.durationMin,
      fareFcfa: params.fareFcfa,
      paymentMethod: params.paymentMethod,
      paymentStatus: (params.paymentMethod === 'cash_on_delivery' ? 'unpaid' : 'pending') as PaymentStatus,
      paymentRef: clampStr(params.paymentRef, 64),
      clientPhoneMasked: maskPhoneNumber(params.phone),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rides/${id}`);
  }
}

export async function listOrdersForRole(uid: string, role: UserRole): Promise<Order[]> {
  try {
    const col = collection(db, 'orders');
    if (role === 'client') {
      const snap = await getDocs(query(col, where('clientId', '==', uid), limit(30)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
    }
    if (role === 'merchant') {
      const snap = await getDocs(query(col, where('merchantOwnerId', '==', uid), limit(30)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
    }
    const [availSnap, mineSnap] = await Promise.all([
      getDocs(query(col, where('status', 'in', ['pending', 'ready_pickup']), limit(20))),
      getDocs(query(col, where('driverId', '==', uid), limit(20))),
    ]);
    const byId: Record<string, Order> = {};
    for (const d of [...availSnap.docs, ...mineSnap.docs]) {
      byId[d.id] = { id: d.id, ...(d.data() as Omit<Order, 'id'>) };
    }
    return Object.values(byId);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function listRidesForRole(uid: string, role: UserRole): Promise<Ride[]> {
  try {
    const col = collection(db, 'rides');
    if (role === 'client') {
      const snap = await getDocs(query(col, where('clientId', '==', uid), limit(30)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ride, 'id'>) }));
    }
    if (role === 'driver') {
      const [availSnap, mineSnap] = await Promise.all([
        getDocs(query(col, where('status', '==', 'requested'), limit(20))),
        getDocs(query(col, where('driverId', '==', uid), limit(20))),
      ]);
      const byId: Record<string, Ride> = {};
      for (const d of [...availSnap.docs, ...mineSnap.docs]) {
        byId[d.id] = { id: d.id, ...(d.data() as Omit<Ride, 'id'>) };
      }
      return Object.values(byId);
    }
    return [];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'rides');
  }
}

export async function advanceOrderStatus(
  orderId: string,
  status: OrderStatus,
  extras?: { driverId?: string; paymentStatus?: PaymentStatus },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      ...(extras?.driverId ? { driverId: extras.driverId } : {}),
      ...(extras?.paymentStatus ? { paymentStatus: extras.paymentStatus } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function advanceRideStatus(
  rideId: string,
  status: RideStatus,
  extras?: { driverId?: string; paymentStatus?: PaymentStatus },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      status,
      ...(extras?.driverId ? { driverId: extras.driverId } : {}),
      ...(extras?.paymentStatus ? { paymentStatus: extras.paymentStatus } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rides/${rideId}`);
  }
}

export async function publishTrackingPoint(params: {
  missionType: 'order' | 'ride';
  missionId: string;
  driverId: string;
  clientId: string;
  lat: number;
  lng: number;
  heading?: number;
}): Promise<void> {
  const id = `${params.missionType}_${params.missionId}`;
  const ref = doc(db, 'tracking_points', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        missionType: params.missionType,
        missionId: params.missionId,
        driverId: params.driverId,
        clientId: params.clientId,
        lat: params.lat,
        lng: params.lng,
        heading: params.heading ?? 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        lat: params.lat,
        lng: params.lng,
        heading: params.heading ?? 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tracking_points/${id}`);
  }
}

export async function addNotification(params: {
  userId: string;
  title: string;
  body: string;
  type: 'order' | 'ride' | 'kyc' | 'system';
}): Promise<void> {
  try {
    await addDoc(collection(db, 'notifications'), {
      userId: params.userId,
      title: clampStr(params.title, 100),
      body: clampStr(params.body, 240),
      type: params.type,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export async function listNotifications(uid: string): Promise<LogobaNotification[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(15)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LogobaNotification, 'id'>) }));
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), limit(15)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LogobaNotification, 'id'>) }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function submitMissionRating(params: {
  missionType: 'order' | 'ride';
  missionId: string;
  fromUserId: string;
  targetUserId?: string;
  score: number;
  comment?: string;
}): Promise<string> {
  const id = `rat_${params.missionType}_${params.missionId}_${params.fromUserId}`.slice(0, 120).replace(/[^a-zA-Z0-9_-]/g, '');
  try {
    await setDoc(doc(db, 'ratings', id), {
      missionType: params.missionType,
      missionId: params.missionId,
      fromUserId: params.fromUserId,
      targetUserId: clampStr(params.targetUserId, 128),
      score: Math.min(5, Math.max(1, Math.round(params.score))),
      comment: clampStr(params.comment, 240),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ratings/${id}`);
  }
}

export async function listMyRatings(uid: string): Promise<MissionRating[]> {
  try {
    const snap = await getDocs(query(collection(db, 'ratings'), where('fromUserId', '==', uid), limit(30)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MissionRating, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ratings');
  }
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Order, 'id'>) } : null;
  } catch {
    return null;
  }
}

export async function getRideById(rideId: string): Promise<Ride | null> {
  try {
    const snap = await getDoc(doc(db, 'rides', rideId));
    return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Ride, 'id'>) } : null;
  } catch {
    return null;
  }
}

export async function listAllKycForAdmin(): Promise<KycProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'kyc_profiles'), limit(40)));
    return snap.docs.map((d) => d.data() as KycProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'kyc_profiles');
  }
}

export async function listAllOrdersForAdmin(): Promise<Order[]> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), limit(40)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function listAllRidesForAdmin(): Promise<Ride[]> {
  try {
    const snap = await getDocs(query(collection(db, 'rides'), limit(40)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ride, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'rides');
  }
}

export async function reviewKycByAdmin(params: {
  targetUid: string;
  decision: 'verified' | 'rejected';
  reviewNote: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'kyc_profiles', params.targetUid), {
      status: params.decision,
      reviewNote: clampStr(params.reviewNote, 240),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', params.targetUid), {
      kycStatus: params.decision,
      updatedAt: serverTimestamp(),
    });
    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: params.targetUid,
      title: params.decision === 'verified' ? 'KYC vérifié' : 'KYC à corriger',
      body:
        params.decision === 'verified'
          ? 'Votre compte Logoba est désormais vérifié.'
          : params.reviewNote.trim() || 'Veuillez vérifier et soumettre à nouveau vos pièces.',
      type: 'kyc',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `kyc_profiles/${params.targetUid}`);
  }
}
