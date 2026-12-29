import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bike,
  CarFront,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  KeyRound,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  Minus,
  Package,
  Plus,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { resolveProductImage } from '../lib/assets';
import {
  advanceOrderStatus,
  advanceRideStatus,
  createOrderRecord,
  createRideRecord,
  listMyRatings,
  submitMissionRating,
} from '../lib/firestoreService';
import {
  CATEGORY_LABELS,
  formatFcfa,
  ORDER_STATUS_LABELS,
  RIDE_STATUS_LABELS,
  tr,
  VEHICLE_LABELS,
} from '../lib/i18n';
import { PAYMENT_PROVIDERS, getPaymentLabel } from '../lib/payments';
import { calculateDeliveryQuote, calculateRideQuote, haversineKm } from '../lib/pricing';
import { MapsWorkspace, type RouteMetrics } from './MapsWorkspace';
import { PlaceSearchInput } from './PlaceSearchInput';
import { SharedTrackModal } from './SharedTrackModal';
import type {
  AppLanguage,
  BusinessCategory,
  CartItem,
  GeoPointLite,
  Merchant,
  Order,
  PaymentMethod,
  Product,
  Ride,
  TrackingPoint,
  VehicleType,
} from '../types/logoba';

export type ClientTab = 'market' | 'mobility' | 'orders';

interface ClientWorkspaceProps {
  uid: string;
  userPhone?: string;
  lang: AppLanguage;
  tab: ClientTab;
  online: boolean;
  dataSaver: boolean;
  showLocalHints: boolean;
  merchants: Merchant[];
  products: Product[];
  orders: Order[];
  rides: Ride[];
  onRefreshData: () => Promise<void>;
  onSeedMarketplace: () => Promise<void>;
  onQueueOffline: (kind: 'create_order' | 'create_ride', label: string, payload: Record<string, unknown>) => void;
  seeding: boolean;
}

function getEffectiveUnitPrice(item: CartItem): { price: number; isWholesale: boolean } {
  const { product, quantity } = item;
  const wholesaleOk =
    typeof product.wholesalePriceFcfa === 'number' &&
    typeof product.wholesaleMinQty === 'number' &&
    product.wholesalePriceFcfa > 0 &&
    quantity >= product.wholesaleMinQty;
  return wholesaleOk
    ? { price: product.wholesalePriceFcfa!, isWholesale: true }
    : { price: product.retailPriceFcfa, isWholesale: false };
}

export function ClientWorkspace({
  uid,
  userPhone,
  lang,
  tab,
  online,
  dataSaver,
  showLocalHints,
  merchants,
  products,
  orders,
  rides,
  onRefreshData,
  onSeedMarketplace,
  onQueueOffline,
  seeding,
}: ClientWorkspaceProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | BusinessCategory>('all');
  const [marketView, setMarketView] = useState<'grid' | 'map'>('grid');
  const [selectedMerchantId, setSelectedMerchantId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [showCartMap, setShowCartMap] = useState(false);
  const [orderDropoffLabel, setOrderDropoffLabel] = useState('Ouaga 2000');
  const [orderDropoffLandmark, setOrderDropoffLandmark] = useState('');
  const [orderDropoffPoint, setOrderDropoffPoint] = useState<{ lat: number; lng: number }>({
    lat: 12.345,
    lng: -1.515,
  });
  const [orderPayment, setOrderPayment] = useState<PaymentMethod>('cash_on_delivery');
  const [orderPaymentRef, setOrderPaymentRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Mobility & Parcel state
  const [bookingPanelOpen, setBookingPanelOpen] = useState(true);
  const [serviceMode, setServiceMode] = useState<'ride' | 'parcel'>('ride');
  const [vehicleType, setVehicleType] = useState<VehicleType>('moto');
  const [parcelDesc, setParcelDesc] = useState('');
  const [parcelWeightKg, setParcelWeightKg] = useState('2');
  const [pickup, setPickup] = useState<GeoPointLite | null>({
    lat: 12.3714,
    lng: -1.5197,
    label: 'Centre-ville, Ouagadougou',
    landmark: '',
  });
  const [dropoff, setDropoff] = useState<GeoPointLite | null>({
    lat: 12.3135,
    lng: -1.5012,
    label: 'Ouaga 2000',
    landmark: '',
  });
  const [pickupLandmark, setPickupLandmark] = useState('');
  const [dropoffLandmark, setDropoffLandmark] = useState('');
  const [pinMode, setPinMode] = useState<'pickup' | 'dropoff' | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics>({
    distanceKm: haversineKm(12.3714, -1.5197, 12.3135, -1.5012),
    durationMin: 18,
    source: 'estimate',
  });
  const [bookingPayment, setBookingPayment] = useState<PaymentMethod>('cash_on_delivery');
  const [bookingPaymentRef, setBookingPaymentRef] = useState('');

  // Tracking & ratings
  const [livePointsByMission, setLivePointsByMission] = useState<Record<string, TrackingPoint>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [trackModalMission, setTrackModalMission] = useState<
    { type: 'order'; data: Order } | { type: 'ride'; data: Ride } | null
  >(null);
  const [ratedMissionIds, setRatedMissionIds] = useState<Record<string, number>>({});
  const [ratingTarget, setRatingTarget] = useState<{
    missionType: 'order' | 'ride';
    missionId: string;
    targetUserId?: string;
    label: string;
  } | null>(null);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  useEffect(() => {
    if (!uid || !online) return;
    void listMyRatings(uid)
      .then((list) => {
        const map: Record<string, number> = {};
        list.forEach((r) => {
          map[`${r.missionType}_${r.missionId}`] = r.score;
        });
        setRatedMissionIds(map);
      })
      .catch(() => undefined);
  }, [uid, online]);

  useEffect(() => {
    if (tab !== 'orders' || !uid || !online) return;
    const q = query(collection(db, 'tracking_points'), where('clientId', '==', uid), limit(10));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, TrackingPoint> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as Omit<TrackingPoint, 'id'>;
          next[`${data.missionType}_${data.missionId}`] = { id: d.id, ...data };
        });
        setLivePointsByMission(next);
      },
      () => undefined,
    );
    return unsubscribe;
  }, [tab, uid, online]);

  const filteredMerchants =
    categoryFilter === 'all' ? merchants : merchants.filter((m) => m.category === categoryFilter);

  const filteredProducts = products.filter((p) => {
    const matchCategory = categoryFilter === 'all' || p.category === categoryFilter;
    const matchMerchant = !selectedMerchantId || p.merchantId === selectedMerchantId;
    return matchCategory && matchMerchant;
  });

  const selectedMerchantObj = selectedMerchantId
    ? merchants.find((m) => m.id === selectedMerchantId) ?? null
    : null;

  const addToCart = (product: Product) => {
    setFeedback(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const step = product.allowFractional ? 0.5 : 1;
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: Number((i.quantity + step).toFixed(1)) } : i,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.product.id !== productId) return i;
          const step = i.product.allowFractional ? 0.5 : 1;
          const next = Number((i.quantity + delta * step).toFixed(1));
          return { ...i, quantity: next };
        })
        .filter((i) => i.quantity > 0),
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const cartSubtotal = cart.reduce((sum, item) => {
    const { price } = getEffectiveUnitPrice(item);
    return sum + Math.round(price * item.quantity);
  }, 0);

  const firstCartMerchant = cart[0]
    ? merchants.find((m) => m.id === cart[0].product.merchantId)
    : undefined;
  const cartEstDistKm = firstCartMerchant
    ? haversineKm(firstCartMerchant.lat, firstCartMerchant.lng, orderDropoffPoint.lat, orderDropoffPoint.lng)
    : 4.5;
  const cartEstWeight = cart.reduce((w, i) => w + Math.max(0.5, i.quantity * 0.8), 0);
  const cartDeliveryQuote = calculateDeliveryQuote(cartEstDistKm, 0, Math.min(35, cartEstWeight));
  const cartTotal = cartSubtotal + (cart.length > 0 ? cartDeliveryQuote.totalFcfa : 0);

  const handleCheckoutCart = async () => {
    if (cart.length === 0) return;
    const summary = cart
      .map((item) => {
        const info = getEffectiveUnitPrice(item);
        return `${item.product.name} (${item.quantity} ${item.product.unit}${info.isWholesale ? ' gros' : ''})`;
      })
      .join(', ')
      .slice(0, 195);

    const first = cart[0].product;
    const pLat = firstCartMerchant?.lat ?? 12.3714;
    const pLng = firstCartMerchant?.lng ?? -1.5197;
    const payload = {
      clientId: uid,
      merchantId: first.merchantId,
      merchantOwnerId: first.ownerId,
      orderType: 'commerce' as const,
      itemSummary: summary,
      quantity: cart.reduce((s, i) => s + i.quantity, 0),
      unit: cart.length === 1 ? first.unit : 'lot',
      pickupLabel: first.merchantName,
      pickupLandmark: firstCartMerchant?.landmark || '',
      pickupLat: pLat,
      pickupLng: pLng,
      dropoffLabel: orderDropoffLabel.trim() || 'Ouagadougou',
      dropoffLandmark: orderDropoffLandmark.trim(),
      dropoffLat: orderDropoffPoint.lat,
      dropoffLng: orderDropoffPoint.lng,
      distanceKm: cartDeliveryQuote.distanceKm,
      durationMin: cartDeliveryQuote.durationMin,
      itemsSubtotalFcfa: cartSubtotal,
      deliveryFeeFcfa: cartDeliveryQuote.totalFcfa,
      totalFcfa: cartTotal,
      weightKg: Math.min(35, Math.max(1, Number(cartEstWeight.toFixed(1)))),
      paymentMethod: orderPayment,
      paymentRef: orderPayment !== 'cash_on_delivery' ? orderPaymentRef.trim() : '',
      phone: userPhone,
    };

    if (!online) {
      onQueueOffline('create_order', payload.itemSummary, payload);
      setCart([]);
      setCartOpen(false);
      setFeedback(
        tr(
          lang,
          'Panier sauvegardé hors ligne. Envoi automatique dès le retour du réseau.',
          'Cart saved offline. Will sync automatically when online.',
        ),
      );
      return;
    }

    setSubmitting(true);
    try {
      await createOrderRecord(payload);
      await onRefreshData();
      setCart([]);
      setOrderPaymentRef('');
      setCartOpen(false);
      setFeedback(
        tr(
          lang,
          `Commande validée (${formatFcfa(cartTotal)}). Retrouvez votre code OTP dans l’onglet Suivi.`,
          `Order placed (${formatFcfa(cartTotal)}). Find your OTP code in the Track tab.`,
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMapPick = (lat: number, lng: number) => {
    const label = `Point carte (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    if (pinMode === 'dropoff') {
      setDropoff({ lat, lng, label, landmark: dropoffLandmark });
      setPinMode(null);
    } else {
      setPickup({ lat, lng, label, landmark: pickupLandmark });
      setPinMode(null);
    }
  };

  const rideQuote = calculateRideQuote(
    routeMetrics.distanceKm,
    routeMetrics.durationMin,
    vehicleType,
  );
  const parcelQuote = calculateDeliveryQuote(
    routeMetrics.distanceKm,
    routeMetrics.durationMin,
    Math.max(0.5, Number(parcelWeightKg) || 1),
  );

  const handleBookMobility = async () => {
    if (!pickup || !dropoff) return;
    setFeedback(null);

    if (serviceMode === 'ride') {
      const payload = {
        clientId: uid,
        vehicleType,
        pickupLabel: pickup.label,
        pickupLandmark,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffLabel: dropoff.label,
        dropoffLandmark,
        dropoffLat: dropoff.lat,
        dropoffLng: dropoff.lng,
        distanceKm: rideQuote.distanceKm,
        durationMin: rideQuote.durationMin,
        fareFcfa: rideQuote.totalFcfa,
        paymentMethod: bookingPayment,
        paymentRef: bookingPayment !== 'cash_on_delivery' ? bookingPaymentRef.trim() : '',
        phone: userPhone,
      };
      if (!online) {
        onQueueOffline('create_ride', `${VEHICLE_LABELS[vehicleType][lang]} · ${dropoff.label}`, payload);
        setFeedback(tr(lang, 'Trajet placé en file hors ligne.', 'Ride queued offline.'));
        return;
      }
      setSubmitting(true);
      try {
        await createRideRecord(payload);
        await onRefreshData();
        setBookingPaymentRef('');
        setFeedback(tr(lang, `Trajet demandé (${formatFcfa(rideQuote.totalFcfa)}).`, `Ride requested (${formatFcfa(rideQuote.totalFcfa)}).`));
      } finally {
        setSubmitting(false);
      }
    } else {
      const summary = parcelDesc.trim() || tr(lang, 'Colis express', 'Express parcel');
      const payload = {
        clientId: uid,
        orderType: 'parcel' as const,
        itemSummary: summary,
        quantity: 1,
        unit: 'colis',
        pickupLabel: pickup.label,
        pickupLandmark,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffLabel: dropoff.label,
        dropoffLandmark,
        dropoffLat: dropoff.lat,
        dropoffLng: dropoff.lng,
        distanceKm: parcelQuote.distanceKm,
        durationMin: parcelQuote.durationMin,
        itemsSubtotalFcfa: 0,
        deliveryFeeFcfa: parcelQuote.totalFcfa,
        totalFcfa: parcelQuote.totalFcfa,
        weightKg: Math.max(0.5, Number(parcelWeightKg) || 1),
        paymentMethod: bookingPayment,
        paymentRef: bookingPayment !== 'cash_on_delivery' ? bookingPaymentRef.trim() : '',
        phone: userPhone,
      };
      if (!online) {
        onQueueOffline('create_order', summary, payload);
        setFeedback(tr(lang, 'Livraison placée en file hors ligne.', 'Delivery queued offline.'));
        return;
      }
      setSubmitting(true);
      try {
        await createOrderRecord(payload);
        await onRefreshData();
        setParcelDesc('');
        setBookingPaymentRef('');
        setFeedback(
          tr(
            lang,
            `Colis demandé (${formatFcfa(parcelQuote.totalFcfa)}). Code OTP disponible dans Suivi.`,
            `Parcel requested (${formatFcfa(parcelQuote.totalFcfa)}). OTP ready in Track.`,
          ),
        );
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleCopyShareLink = async (id: string, type: 'order' | 'ride') => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#track=${type}:${id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Ignore clipboard failure cleanly
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSubmitRating = async () => {
    if (!ratingTarget) return;
    setSubmitting(true);
    try {
      await submitMissionRating({
        missionType: ratingTarget.missionType,
        missionId: ratingTarget.missionId,
        fromUserId: uid,
        targetUserId: ratingTarget.targetUserId,
        score: ratingScore,
        comment: ratingComment,
      });
      setRatedMissionIds((prev) => ({
        ...prev,
        [`${ratingTarget.missionType}_${ratingTarget.missionId}`]: ratingScore,
      }));
      setRatingTarget(null);
      setRatingComment('');
      setFeedback(tr(lang, 'Merci pour votre avis !', 'Thanks for your rating!'));
    } finally {
      setSubmitting(false);
    }
  };

  if (tab === 'market') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-[#121915]">
              {tr(lang, 'Marché local', 'Local marketplace')}
            </h1>
            <p className="text-sm text-[#4A554E]">
              {showLocalHints
                ? 'Raaga · Sugu — Boutiques, pépinières & gros/détail'
                : tr(
                    lang,
                    'Boutiques, pépinières et ateliers · Détail, gros & quantités fractionnées',
                    'Local shops, nurseries and workshops · Retail, wholesale & fractional units',
                  )}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {merchants.length === 0 && online && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void onSeedMarketplace()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#008A3E] text-white text-sm font-semibold hover:bg-[#006B30] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                {seeding
                  ? tr(lang, 'Chargement...', 'Loading...')
                  : tr(lang, 'Charger des exemples', 'Load sample shops')}
              </button>
            )}

            <div className="inline-flex rounded-xl bg-white border border-[#D4DAD2] p-1">
              <button
                type="button"
                onClick={() => setMarketView('grid')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  marketView === 'grid' ? 'bg-[#008A3E] text-white' : 'text-[#4A554E] hover:text-[#121915]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {tr(lang, 'Liste', 'Grid')}
              </button>
              <button
                type="button"
                onClick={() => setMarketView('map')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  marketView === 'map' ? 'bg-[#008A3E] text-white' : 'text-[#4A554E] hover:text-[#121915]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                {tr(lang, 'Carte', 'Map')}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[#121915] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>
                {tr(lang, 'Panier', 'Cart')} ({cart.length})
              </span>
            </button>
          </div>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/25 text-sm text-[#006B30] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(['all', 'pepiniere', 'boutique', 'atelier', 'grossiste', 'services'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                setSelectedMerchantId(null);
              }}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#121915] text-white'
                  : 'bg-white border border-[#E1E5DF] text-[#4A554E] hover:text-[#121915]'
              }`}
            >
              {cat === 'all' ? tr(lang, 'Tous', 'All') : CATEGORY_LABELS[cat][lang]}
            </button>
          ))}
        </div>

        {marketView === 'map' && (
          <div className="fixed inset-x-0 top-[60px] md:top-[68px] bottom-16 md:bottom-0 z-20 bg-[#EAECE8]">
            <MapsWorkspace
              pickup={null}
              dropoff={null}
              merchantMarkers={filteredMerchants}
              onSelectMerchant={(merchant) => {
                setSelectedMerchantId(merchant.id);
                setMarketView('grid');
              }}
              pinMode={null}
              onMapPick={() => undefined}
              lang={lang}
              online={online}
              fullBleed
              heightClass="h-full"
            />

            <div className="absolute top-3 left-3 right-3 sm:right-auto z-20 pointer-events-none flex flex-col gap-2 max-w-[calc(100%-24px)] sm:max-w-md">
              <div className="pointer-events-auto flex items-center gap-2 flex-wrap bg-white/95 backdrop-blur-md border border-[#D4DAD2] rounded-xl p-1.5 shadow-md w-fit">
                <button
                  type="button"
                  onClick={() => setMarketView('grid')}
                  className="min-h-[36px] px-3 rounded-lg bg-[#F1F3EF] hover:bg-[#E1E5DF] text-xs font-semibold text-[#121915] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  {tr(lang, 'Liste', 'Grid')}
                </button>
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#121915] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>{cart.length}</span>
                </button>
              </div>
            </div>

            <div className="absolute bottom-3 left-3 right-3 z-20 pointer-events-none flex items-center justify-between gap-2 flex-wrap">
              <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
                {(['all', 'pepiniere', 'boutique', 'atelier', 'grossiste', 'services'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat);
                      setSelectedMerchantId(null);
                    }}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm ${
                      categoryFilter === cat
                        ? 'bg-[#008A3E] text-white'
                        : 'bg-white/95 border border-[#D4DAD2] text-[#121915]'
                    }`}
                  >
                    {cat === 'all' ? tr(lang, 'Tous', 'All') : CATEGORY_LABELS[cat][lang]}
                  </button>
                ))}
              </div>
              <div className="pointer-events-auto px-3 py-1.5 rounded-lg bg-white/95 border border-[#D4DAD2] text-xs font-semibold text-[#121915] shadow-sm">
                {tr(
                  lang,
                  `${filteredMerchants.length} commerce(s)`,
                  `${filteredMerchants.length} shop(s)`,
                )}
              </div>
            </div>
          </div>
        )}

        {selectedMerchantObj && (
          <div className="p-3 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/30 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#006B30] inline-flex items-center gap-1.5">
              <Store className="w-4 h-4 shrink-0" />
              {selectedMerchantObj.name} · {selectedMerchantObj.district}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMerchantId(null)}
              className="text-xs font-semibold text-[#121915] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              {tr(lang, 'Tout afficher', 'Show all')}
            </button>
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-8 text-center space-y-3">
            <Store className="w-8 h-8 text-[#008A3E] mx-auto" />
            <h2 className="text-lg font-bold text-[#121915]">
              {tr(lang, 'Aucun article disponible pour le moment', 'No products available yet')}
            </h2>
            <p className="text-sm text-[#4A554E] max-w-md mx-auto">
              {tr(
                lang,
                'Chargez des commerces pilotes ou basculez vers le rôle Commerçant pour publier vos produits.',
                'Load sample local shops or switch to Merchant role to publish your own catalog.',
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProducts.map((product) => {
              const inCart = cart.find((i) => i.product.id === product.id);
              return (
                <article
                  key={product.id}
                  className="bg-white border border-[#E1E5DF] rounded-2xl overflow-hidden flex flex-col"
                >
                  {dataSaver ? (
                    <div className="h-24 bg-[#F1F3EF] flex items-center justify-center gap-2 text-[#4A554E] text-xs font-semibold">
                      <Store className="w-5 h-5 text-[#008A3E]" />
                      <span>{CATEGORY_LABELS[product.category]?.[lang]}</span>
                    </div>
                  ) : (
                    <div className="aspect-[4/3] bg-[#EAECE8] overflow-hidden">
                      <img
                        src={resolveProductImage(product)}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-xs text-[#4A554E]">
                        {CATEGORY_LABELS[product.category]?.[lang] || product.category}
                        <span aria-hidden="true"> · </span>
                        <span>{product.merchantName}</span>
                      </p>
                      <h3 className="text-base font-bold text-[#121915]">{product.name}</h3>
                      {product.description && (
                        <p className="text-xs text-[#4A554E] line-clamp-2">{product.description}</p>
                      )}
                    </div>

                    <div className="space-y-3 pt-2 border-t border-[#E1E5DF]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-base font-extrabold text-[#008A3E] tabular-nums">
                          {formatFcfa(product.retailPriceFcfa)}
                        </span>
                        <span className="text-xs text-[#4A554E]">/ {product.unit}</span>
                      </div>
                      {product.wholesalePriceFcfa && product.wholesaleMinQty && (
                        <p className="text-xs text-[#4A554E] tabular-nums">
                          {tr(
                            lang,
                            `Gros dès ${product.wholesaleMinQty} : ${formatFcfa(product.wholesalePriceFcfa)}`,
                            `Wholesale ${product.wholesaleMinQty}+ : ${formatFcfa(product.wholesalePriceFcfa)}`,
                          )}
                        </p>
                      )}
                      {inCart ? (
                        <div className="flex items-center justify-between gap-2 bg-[#EBF5EE] rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, -1)}
                            className="w-10 h-10 rounded-lg bg-white text-[#121915] flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="text-sm font-bold text-[#006B30] tabular-nums">
                            {inCart.quantity} {product.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, 1)}
                            className="w-10 h-10 rounded-lg bg-[#008A3E] text-white flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(product)}
                          className="w-full min-h-[44px] rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white text-sm font-semibold transition-colors cursor-pointer"
                        >
                          {showLocalHints
                            ? tr(lang, 'Ajouter au panier · Raam', 'Add to cart')
                            : tr(lang, 'Ajouter au panier', 'Add to cart')}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Multi-item Cart Drawer */}
        {cartOpen && (
          <div className="fixed inset-0 z-50 bg-[#121915]/50 backdrop-blur-xs flex justify-end">
            <div className="w-full max-w-md bg-white h-full overflow-y-auto p-5 space-y-5 shadow-2xl flex flex-col">
              <div className="flex items-center justify-between border-b border-[#E1E5DF] pb-4">
                <h2 className="text-lg font-extrabold text-[#121915] flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-[#008A3E]" />
                  {tr(lang, 'Mon panier', 'My cart')}
                </h2>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="w-9 h-9 rounded-xl bg-[#F1F3EF] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {cart.length === 0 ? (
                <p className="text-sm text-[#4A554E] py-8 text-center">
                  {tr(lang, 'Votre panier est vide.', 'Your cart is empty.')}
                </p>
              ) : (
                <div className="space-y-5 flex-1">
                  <div className="space-y-3">
                    {cart.map((item) => {
                      const eff = getEffectiveUnitPrice(item);
                      return (
                        <div key={item.product.id} className="p-3 rounded-xl bg-[#F8F9F7] border border-[#E1E5DF] space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold text-[#121915]">{item.product.name}</p>
                              <p className="text-xs text-[#4A554E] tabular-nums">
                                {formatFcfa(eff.price)} / {item.product.unit}
                                {eff.isWholesale ? tr(lang, ' · tarif gros', ' · wholesale') : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.product.id)}
                              className="text-[#A01520] p-1 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.product.id, -1)}
                                className="w-8 h-8 rounded-lg bg-white border border-[#D4DAD2] flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-bold tabular-nums">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.product.id, 1)}
                                className="w-8 h-8 rounded-lg bg-[#008A3E] text-white flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="text-sm font-extrabold text-[#121915] tabular-nums">
                              {formatFcfa(eff.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#121915]">
                        {tr(lang, 'Adresse de livraison', 'Delivery address')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCartMap((v) => !v)}
                        className="text-xs font-semibold text-[#008A3E] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        {showCartMap
                          ? tr(lang, 'Masquer la carte', 'Hide map')
                          : tr(lang, 'Fixer sur la carte', 'Pin on map')}
                      </button>
                    </div>
                    {showCartMap && (
                      <MapsWorkspace
                        pickup={
                          firstCartMerchant
                            ? {
                                lat: firstCartMerchant.lat,
                                lng: firstCartMerchant.lng,
                                label: firstCartMerchant.name,
                              }
                            : null
                        }
                        dropoff={{
                          lat: orderDropoffPoint.lat,
                          lng: orderDropoffPoint.lng,
                          label: orderDropoffLabel || 'Livraison',
                        }}
                        pinMode="dropoff"
                        onMapPick={(lat, lng) => {
                          setOrderDropoffPoint({ lat, lng });
                          setOrderDropoffLabel(`Point GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
                        }}
                        lang={lang}
                        online={online}
                        heightClass="h-[220px]"
                      />
                    )}
                    <input
                      type="text"
                      value={orderDropoffLabel}
                      onChange={(e) => setOrderDropoffLabel(e.target.value)}
                      placeholder={tr(lang, 'Quartier de livraison', 'Delivery district')}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4DAD2] text-sm"
                    />
                    <input
                      type="text"
                      value={orderDropoffLandmark}
                      onChange={(e) => setOrderDropoffLandmark(e.target.value)}
                      placeholder={tr(lang, 'Repère local (école, carrefour, marché...)', 'Local landmark...')}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4DAD2] text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      {PAYMENT_PROVIDERS.map((pp) => (
                        <button
                          key={pp.id}
                          type="button"
                          onClick={() => setOrderPayment(pp.id)}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border text-left cursor-pointer ${
                            orderPayment === pp.id
                              ? 'bg-[#EBF5EE] border-[#008A3E] text-[#006B30]'
                              : 'bg-white border-[#D4DAD2] text-[#121915]'
                          }`}
                        >
                          {getPaymentLabel(pp.id, lang)}
                        </button>
                      ))}
                    </div>
                    {orderPayment !== 'cash_on_delivery' && (
                      <input
                        type="text"
                        value={orderPaymentRef}
                        onChange={(e) => setOrderPaymentRef(e.target.value)}
                        maxLength={64}
                        placeholder={tr(
                          lang,
                          'Réf. transaction Mobile Money (ex: OM2401...)',
                          'Mobile Money tx reference (optional)',
                        )}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4DAD2] text-xs"
                      />
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-[#F8F9F7] border border-[#E1E5DF] space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between text-[#4A554E]">
                      <span>{tr(lang, 'Sous-total articles', 'Items subtotal')}</span>
                      <span>{formatFcfa(cartSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-[#4A554E]">
                      <span>{tr(lang, `Livraison (${cartDeliveryQuote.distanceKm} km)`, `Delivery (${cartDeliveryQuote.distanceKm} km)`)}</span>
                      <span>{formatFcfa(cartDeliveryQuote.totalFcfa)}</span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-[#121915] pt-2 border-t border-[#E1E5DF]">
                      <span>{tr(lang, 'Total', 'Total')}</span>
                      <span className="text-[#008A3E]">{formatFcfa(cartTotal)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleCheckoutCart()}
                    className="w-full min-h-[52px] rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                  >
                    {submitting
                      ? tr(lang, 'Validation...', 'Submitting...')
                      : tr(lang, 'Valider la commande', 'Place order')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (tab === 'mobility') {
    const activeQuote = serviceMode === 'ride' ? rideQuote : parcelQuote;
    return (
      <div className="fixed inset-x-0 top-[60px] md:top-[68px] bottom-16 md:bottom-0 z-20 bg-[#EAECE8]">
        <MapsWorkspace
          pickup={pickup}
          dropoff={dropoff}
          pinMode={pinMode}
          onMapPick={handleMapPick}
          onRouteMetrics={setRouteMetrics}
          lang={lang}
          online={online}
          fullBleed
          heightClass="h-full"
        />

        {/* Floating Fullscreen-Friendly Booking Drawer (Left on desktop, bottom sheet on mobile) */}
        <div className="absolute bottom-3 left-3 right-3 lg:bottom-4 lg:left-4 lg:right-auto lg:top-3 lg:w-[400px] z-20 pointer-events-none flex flex-col justify-end lg:justify-start">
          <div className="pointer-events-auto bg-white/95 backdrop-blur-md border border-[#D4DAD2] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[68vh] lg:max-h-[calc(100%-8px)]">
            <div className="px-4 py-3 border-b border-[#E1E5DF] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-[#F1F3EF] rounded-xl">
                <button
                  type="button"
                  onClick={() => setServiceMode('ride')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    serviceMode === 'ride' ? 'bg-white text-[#121915] shadow-xs' : 'text-[#4A554E]'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5" />
                  {tr(lang, 'Trajet', 'Ride')}
                </button>
                <button
                  type="button"
                  onClick={() => setServiceMode('parcel')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    serviceMode === 'parcel' ? 'bg-white text-[#121915] shadow-xs' : 'text-[#4A554E]'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  {tr(lang, 'Colis', 'Parcel')}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-[#008A3E] tabular-nums">
                  {formatFcfa(activeQuote.totalFcfa)}
                </span>
                <button
                  type="button"
                  onClick={() => setBookingPanelOpen((o) => !o)}
                  aria-label={
                    bookingPanelOpen
                      ? tr(lang, 'Réduire le panneau', 'Collapse panel')
                      : tr(lang, 'Ouvrir le panneau', 'Expand panel')
                  }
                  className="w-8 h-8 rounded-lg bg-[#F1F3EF] hover:bg-[#E1E5DF] flex items-center justify-center text-[#121915] cursor-pointer"
                >
                  {bookingPanelOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {bookingPanelOpen && (
              <div className="p-4 space-y-4 overflow-y-auto">
                {feedback && (
                  <div className="p-3 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/25 text-xs text-[#006B30] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{feedback}</span>
                  </div>
                )}

                <PlaceSearchInput
                  label={tr(lang, 'Point de départ (A)', 'Pickup point (A)')}
                  placeholder={tr(lang, 'Quartier, carrefour, marché...', 'District, crossroads, market...')}
                  landmarkPlaceholder={tr(lang, 'Repère local départ...', 'Pickup landmark...')}
                  value={pickup}
                  landmarkValue={pickupLandmark}
                  onLandmarkChange={setPickupLandmark}
                  onSelect={setPickup}
                  lang={lang}
                  activePinMode={pinMode === 'pickup'}
                  onRequestPinMode={() => setPinMode(pinMode === 'pickup' ? null : 'pickup')}
                />

                <PlaceSearchInput
                  label={tr(lang, 'Destination (B)', 'Destination (B)')}
                  placeholder={tr(lang, 'Où allez-vous ?', 'Where are you going?')}
                  landmarkPlaceholder={tr(lang, 'Repère local arrivée...', 'Dropoff landmark...')}
                  value={dropoff}
                  landmarkValue={dropoffLandmark}
                  onLandmarkChange={setDropoffLandmark}
                  onSelect={setDropoff}
                  lang={lang}
                  activePinMode={pinMode === 'dropoff'}
                  onRequestPinMode={() => setPinMode(pinMode === 'dropoff' ? null : 'dropoff')}
                />

                {serviceMode === 'ride' ? (
                  <div className="grid grid-cols-3 gap-2">
                    {(['moto', 'tricycle', 'car'] as VehicleType[]).map((vt) => {
                      const Icon = vt === 'car' ? CarFront : Bike;
                      return (
                        <button
                          key={vt}
                          type="button"
                          onClick={() => setVehicleType(vt)}
                          className={`min-h-[54px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-semibold cursor-pointer ${
                            vehicleType === vt
                              ? 'bg-[#008A3E] border-[#008A3E] text-white'
                              : 'bg-white border-[#D4DAD2] text-[#121915]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{VEHICLE_LABELS[vt][lang].split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={parcelDesc}
                      onChange={(e) => setParcelDesc(e.target.value)}
                      placeholder={tr(lang, 'Contenu du colis', 'Parcel contents')}
                      className="sm:col-span-2 w-full min-h-[44px] px-3 rounded-xl border border-[#D4DAD2] text-sm"
                    />
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={parcelWeightKg}
                      onChange={(e) => setParcelWeightKg(e.target.value)}
                      placeholder="kg"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4DAD2] text-sm tabular-nums"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(['cash_on_delivery', 'orange_money', 'wave', 'mtn_momo'] as PaymentMethod[]).map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => setBookingPayment(pm)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          bookingPayment === pm
                            ? 'bg-[#EBF5EE] border-[#008A3E] text-[#006B30]'
                            : 'bg-white border-[#D4DAD2] text-[#4A554E]'
                        }`}
                      >
                        {getPaymentLabel(pm, lang)}
                      </button>
                    ))}
                  </div>
                  {bookingPayment !== 'cash_on_delivery' && (
                    <input
                      type="text"
                      value={bookingPaymentRef}
                      onChange={(e) => setBookingPaymentRef(e.target.value)}
                      maxLength={64}
                      placeholder={tr(lang, 'Réf. Mobile Money (optionnel)', 'Mobile Money tx ref (optional)')}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#D4DAD2] text-xs"
                    />
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#F8F9F7] border border-[#E1E5DF] flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[#4A554E]">
                    {activeQuote.distanceKm} km · {activeQuote.durationMin} min
                  </span>
                  <span className="text-[#4A554E]">
                    {routeMetrics.source === 'routes_api' ? 'Google Routes' : tr(lang, 'Estimation', 'Estimate')}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={submitting || !pickup || !dropoff}
                  onClick={() => void handleBookMobility()}
                  className="w-full min-h-[48px] rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? tr(lang, 'Envoi...', 'Sending...')
                    : serviceMode === 'ride'
                      ? tr(lang, 'Commander ce trajet', 'Confirm ride')
                      : tr(lang, 'Demander un livreur', 'Request courier')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Orders & Live Tracking Tab
  const combinedCount = orders.length + rides.length;
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold text-[#121915]">
          {tr(lang, 'Suivi des commandes & trajets', 'Orders & live tracking')}
        </h1>
        <p className="text-sm text-[#4A554E]">
          {tr(
            lang,
            'Communiquez le code OTP au livreur à la remise et notez la prestation.',
            'Share the OTP code on handover and rate completed missions.',
          )}
        </p>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/25 text-sm text-[#006B30] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {combinedCount === 0 ? (
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-8 text-center space-y-2">
          <ShoppingBag className="w-8 h-8 text-[#6A756E] mx-auto" />
          <h2 className="text-base font-bold text-[#121915]">
            {tr(lang, 'Aucune mission en cours', 'No active orders or rides')}
          </h2>
        </div>
      ) : (
        <div className="space-y-4">
          {rides.map((ride) => {
            const rated = ratedMissionIds[`ride_${ride.id}`];
            return (
              <article key={ride.id} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#C81E2B]">
                      {VEHICLE_LABELS[ride.vehicleType][lang]} · {RIDE_STATUS_LABELS[ride.status][lang]}
                    </p>
                    <h3 className="text-base font-bold text-[#121915]">
                      {ride.pickupLabel} → {ride.dropoffLabel}
                    </h3>
                    <p className="text-xs text-[#4A554E] tabular-nums">
                      {ride.distanceKm} km · {formatFcfa(ride.fareFcfa)} · {getPaymentLabel(ride.paymentMethod, lang)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTrackModalMission({ type: 'ride', data: ride })}
                      className="min-h-[40px] px-3 rounded-xl bg-[#EBF5EE] text-[#006B30] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {tr(lang, 'Suivre', 'Track')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(ride.id, 'ride')}
                      className="min-h-[40px] px-3 rounded-xl border border-[#D4DAD2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {copiedId === ride.id ? tr(lang, 'Copié', 'Copied') : tr(lang, 'Partager', 'Share')}
                    </button>
                    {ride.status === 'completed' && !rated && (
                      <button
                        type="button"
                        onClick={() =>
                          setRatingTarget({
                            missionType: 'ride',
                            missionId: ride.id,
                            targetUserId: ride.driverId,
                            label: `${ride.pickupLabel} → ${ride.dropoffLabel}`,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-[#FEF8DF] border border-[#F2C200] text-[#121915] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                        {tr(lang, 'Noter', 'Rate')}
                      </button>
                    )}
                    {rated && (
                      <span className="text-xs font-semibold text-[#9A6F00]">★ {rated}/5</span>
                    )}
                    {(ride.status === 'requested' || ride.status === 'accepted') && (
                      <button
                        type="button"
                        onClick={async () => {
                          await advanceRideStatus(ride.id, 'cancelled');
                          await onRefreshData();
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#FCEEEF] text-[#A01520] text-xs font-semibold cursor-pointer"
                      >
                        {tr(lang, 'Annuler', 'Cancel')}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {orders.map((order) => {
            const rated = ratedMissionIds[`order_${order.id}`];
            return (
              <article key={order.id} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#008A3E]">
                      {order.orderType === 'parcel' ? tr(lang, 'Colis', 'Parcel') : tr(lang, 'Boutique', 'Shop')} ·{' '}
                      {ORDER_STATUS_LABELS[order.status][lang]}
                    </p>
                    <h3 className="text-base font-bold text-[#121915]">{order.itemSummary}</h3>
                    <p className="text-xs text-[#4A554E] flex items-center gap-1.5 flex-wrap tabular-nums">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>
                        {order.pickupLabel} → {order.dropoffLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatFcfa(order.totalFcfa)}</span>
                      {order.deliveryOtp && order.status !== 'delivered' && order.status !== 'cancelled' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-bold text-[#121915] inline-flex items-center gap-1">
                            <KeyRound className="w-3.5 h-3.5 text-[#9A6F00]" />
                            OTP {order.deliveryOtp}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTrackModalMission({ type: 'order', data: order })}
                      className="min-h-[40px] px-3 rounded-xl bg-[#EBF5EE] text-[#006B30] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {tr(lang, 'Suivre', 'Track')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(order.id, 'order')}
                      className="min-h-[40px] px-3 rounded-xl border border-[#D4DAD2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {copiedId === order.id ? tr(lang, 'Copié', 'Copied') : tr(lang, 'Partager', 'Share')}
                    </button>
                    {order.status === 'delivered' && !rated && (
                      <button
                        type="button"
                        onClick={() =>
                          setRatingTarget({
                            missionType: 'order',
                            missionId: order.id,
                            targetUserId: order.driverId || order.merchantOwnerId,
                            label: order.itemSummary,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-[#FEF8DF] border border-[#F2C200] text-[#121915] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                        {tr(lang, 'Noter', 'Rate')}
                      </button>
                    )}
                    {rated && (
                      <span className="text-xs font-semibold text-[#9A6F00]">★ {rated}/5</span>
                    )}
                    {(order.status === 'pending' || order.status === 'accepted_merchant') && (
                      <button
                        type="button"
                        onClick={async () => {
                          await advanceOrderStatus(order.id, 'cancelled');
                          await onRefreshData();
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#FCEEEF] text-[#A01520] text-xs font-semibold cursor-pointer"
                      >
                        {tr(lang, 'Annuler', 'Cancel')}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SharedTrackModal
        lang={lang}
        online={online}
        mission={trackModalMission}
        livePoint={
          trackModalMission
            ? livePointsByMission[`${trackModalMission.type}_${trackModalMission.data.id}`] ?? null
            : null
        }
        onClose={() => setTrackModalMission(null)}
      />

      {ratingTarget && (
        <div className="fixed inset-0 z-50 bg-[#121915]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#121915]">
              {tr(lang, 'Noter la prestation', 'Rate this mission')}
            </h3>
            <p className="text-xs text-[#4A554E] truncate">{ratingTarget.label}</p>
            <div className="flex items-center gap-2 justify-center py-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRatingScore(n)}
                  className={`w-11 h-11 rounded-xl font-bold text-base cursor-pointer border ${
                    ratingScore >= n
                      ? 'bg-[#F2C200] border-[#D9AA00] text-[#121915]'
                      : 'bg-[#F8F9F7] border-[#E1E5DF] text-[#6A756E]'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              maxLength={240}
              placeholder={tr(lang, 'Commentaire (optionnel)...', 'Optional comment...')}
              className="w-full p-3 rounded-xl border border-[#D4DAD2] text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRatingTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#D4DAD2] text-sm font-semibold cursor-pointer"
              >
                {tr(lang, 'Annuler', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitRating()}
                className="flex-1 min-h-[44px] rounded-xl bg-[#008A3E] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {tr(lang, 'Envoyer', 'Submit')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
