import { useState } from 'react';
import { Bike, CheckCircle2, KeyRound, MapPin, Navigation, Package } from 'lucide-react';
import {
  advanceOrderStatus,
  advanceRideStatus,
  publishTrackingPoint,
} from '../lib/firestoreService';
import {
  formatFcfa,
  ORDER_STATUS_LABELS,
  RIDE_STATUS_LABELS,
  tr,
  VEHICLE_LABELS,
} from '../lib/i18n';
import { DriverEarningsView } from './DriverEarningsView';
import { MapsWorkspace } from './MapsWorkspace';
import type { AppLanguage, Order, Ride } from '../types/logoba';

export type DriverTab = 'available' | 'active' | 'earnings';

interface DriverWorkspaceProps {
  uid: string;
  lang: AppLanguage;
  tab: DriverTab;
  online: boolean;
  orders: Order[];
  rides: Ride[];
  onRefreshData: () => Promise<void>;
}

export function DriverWorkspace({
  uid,
  lang,
  tab,
  online,
  orders,
  rides,
  onRefreshData,
}: DriverWorkspaceProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [mapMissionId, setMapMissionId] = useState<string | null>(null);
  const [lastDriverPos, setLastDriverPos] = useState<{ lat: number; lng: number } | null>(null);

  const openOrders = orders.filter((o) => !o.driverId && (o.status === 'pending' || o.status === 'ready_pickup'));
  const openRides = rides.filter((r) => !r.driverId && r.status === 'requested');

  const myActiveOrders = orders.filter((o) => o.driverId === uid && !['delivered', 'cancelled'].includes(o.status));
  const myActiveRides = rides.filter((r) => r.driverId === uid && !['completed', 'cancelled'].includes(r.status));

  const earnedDeliveryFcfa = orders
    .filter((o) => o.driverId === uid && o.status === 'delivered')
    .reduce((sum, o) => sum + o.deliveryFeeFcfa, 0);
  const earnedRideFcfa = rides
    .filter((r) => r.driverId === uid && r.status === 'completed')
    .reduce((sum, r) => sum + r.fareFcfa, 0);
  const totalEarnedFcfa = earnedDeliveryFcfa + earnedRideFcfa;

  const sendLivePosition = async (
    missionType: 'order' | 'ride',
    missionId: string,
    clientId: string,
    fallbackLat: number,
    fallbackLng: number,
  ) => {
    setBusyId(missionId);
    setNotice(null);
    setErrorMsg(null);
    try {
      let lat = fallbackLat;
      let lng = fallbackLng;
      if (navigator.geolocation) {
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              lat = pos.coords.latitude;
              lng = pos.coords.longitude;
              resolve();
            },
            () => resolve(),
            { timeout: 3000 },
          );
        });
      }
      await publishTrackingPoint({
        missionType,
        missionId,
        driverId: uid,
        clientId,
        lat,
        lng,
      });
      setLastDriverPos({ lat, lng });
      setMapMissionId(missionId);
      setNotice(tr(lang, 'Position GPS partagée avec le client.', 'GPS position shared with customer.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteOrderWithOtp = async (order: Order) => {
    setErrorMsg(null);
    if (order.deliveryOtp) {
      const entered = (otpInputs[order.id] || '').trim();
      if (entered !== order.deliveryOtp) {
        setErrorMsg(
          tr(
            lang,
            'Code OTP incorrect. Demandez le code à 4 chiffres au client avant de valider la remise.',
            'Invalid OTP code. Ask the customer for the 4-digit handover code.',
          ),
        );
        return;
      }
    }
    setBusyId(order.id);
    try {
      await advanceOrderStatus(order.id, 'delivered', { paymentStatus: 'paid' });
      await onRefreshData();
      setNotice(tr(lang, 'Livraison confirmée avec succès.', 'Delivery confirmed.'));
    } finally {
      setBusyId(null);
    }
  };

  if (tab === 'earnings') {
    return (
      <DriverEarningsView
        uid={uid}
        lang={lang}
        orders={orders}
        rides={rides}
        onRefreshData={onRefreshData}
      />
    );
  }

  if (tab === 'available') {
    const totalOpen = openOrders.length + openRides.length;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-4">
            <p className="text-xs text-[#4A554E]">{tr(lang, 'Gains cumulés', 'Total earnings')}</p>
            <p className="text-xl font-extrabold text-[#008A3E] tabular-nums">{formatFcfa(totalEarnedFcfa)}</p>
          </div>
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-4">
            <p className="text-xs text-[#4A554E]">{tr(lang, 'Missions actives', 'Active missions')}</p>
            <p className="text-xl font-extrabold text-[#121915] tabular-nums">{myActiveOrders.length + myActiveRides.length}</p>
          </div>
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-4 col-span-2 sm:col-span-1">
            <p className="text-xs text-[#4A554E]">{tr(lang, 'Courses disponibles', 'Open missions')}</p>
            <p className="text-xl font-extrabold text-[#C81E2B] tabular-nums">{totalOpen}</p>
          </div>
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-[#121915]">{tr(lang, 'Missions disponibles', 'Available missions')}</h1>
          <p className="text-sm text-[#4A554E]">
            {tr(
              lang,
              'Les numéros clients restent masqués avant l’acceptation.',
              'Customer numbers stay masked before accepting.',
            )}
          </p>
        </div>

        {totalOpen === 0 ? (
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-8 text-center space-y-2">
            <Bike className="w-8 h-8 text-[#008A3E] mx-auto" />
            <p className="text-base font-bold text-[#121915]">{tr(lang, 'Aucune course en attente', 'No open missions right now')}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {openRides.map((ride) => (
              <div key={ride.id} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#C81E2B]">{VEHICLE_LABELS[ride.vehicleType][lang]} · {ride.distanceKm} km</p>
                    <h3 className="text-base font-bold text-[#121915]">{ride.pickupLabel} → {ride.dropoffLabel}</h3>
                    <p className="text-xs text-[#4A554E] tabular-nums">{formatFcfa(ride.fareFcfa)} · {ride.clientPhoneMasked || '+226 •• •• ••'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setMapMissionId((cur) => (cur === ride.id ? null : ride.id))}
                      className="min-h-[48px] px-4 rounded-xl border border-[#D4DAD2] bg-[#F8F9F7] text-[#121915] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MapPin className="w-4 h-4 text-[#008A3E]" />
                      {mapMissionId === ride.id ? tr(lang, 'Masquer', 'Hide map') : tr(lang, 'Carte', 'Map')}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ride.id}
                      onClick={async () => {
                        setBusyId(ride.id);
                        try {
                          await advanceRideStatus(ride.id, 'accepted', { driverId: uid });
                          await onRefreshData();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="min-h-[48px] px-5 rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      {tr(lang, 'Accepter le trajet', 'Accept ride')}
                    </button>
                  </div>
                </div>
                {mapMissionId === ride.id && (
                  <MapsWorkspace
                    pickup={{ lat: ride.pickupLat, lng: ride.pickupLng, label: ride.pickupLabel }}
                    dropoff={{ lat: ride.dropoffLat, lng: ride.dropoffLng, label: ride.dropoffLabel }}
                    pinMode={null}
                    onMapPick={() => undefined}
                    lang={lang}
                    online={online}
                    heightClass="h-[240px]"
                  />
                )}
              </div>
            ))}

            {openOrders.map((order) => (
              <div key={order.id} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#008A3E] flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      {order.itemSummary} · {order.distanceKm} km
                    </p>
                    <h3 className="text-base font-bold text-[#121915]">{order.pickupLabel} → {order.dropoffLabel}</h3>
                    <p className="text-xs text-[#4A554E] tabular-nums">{tr(lang, 'Gain course', 'Fee')}: {formatFcfa(order.deliveryFeeFcfa)} · {order.clientPhoneMasked || '+226 •• •• ••'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setMapMissionId((cur) => (cur === order.id ? null : order.id))}
                      className="min-h-[48px] px-4 rounded-xl border border-[#D4DAD2] bg-[#F8F9F7] text-[#121915] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MapPin className="w-4 h-4 text-[#008A3E]" />
                      {mapMissionId === order.id ? tr(lang, 'Masquer', 'Hide map') : tr(lang, 'Carte', 'Map')}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={async () => {
                        setBusyId(order.id);
                        try {
                          await advanceOrderStatus(order.id, 'assigned', { driverId: uid });
                          await onRefreshData();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="min-h-[48px] px-5 rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      {tr(lang, 'Accepter la livraison', 'Accept delivery')}
                    </button>
                  </div>
                </div>
                {mapMissionId === order.id && (
                  <MapsWorkspace
                    pickup={{ lat: order.pickupLat, lng: order.pickupLng, label: order.pickupLabel }}
                    dropoff={{ lat: order.dropoffLat, lng: order.dropoffLng, label: order.dropoffLabel }}
                    pinMode={null}
                    onMapPick={() => undefined}
                    lang={lang}
                    online={online}
                    heightClass="h-[240px]"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold text-[#121915]">{tr(lang, 'Mes missions en cours', 'My active missions')}</h1>
        <p className="text-sm text-[#4A554E]">
          {tr(
            lang,
            'Partagez votre position GPS et validez le code OTP client à la livraison.',
            'Share your GPS position and confirm the customer OTP on delivery.',
          )}
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/25 text-sm text-[#006B30] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FCEEEF] border border-[#C81E2B]/25 text-sm text-[#A01520]">
          {errorMsg}
        </div>
      )}

      {myActiveRides.length === 0 && myActiveOrders.length === 0 ? (
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-8 text-center text-sm text-[#4A554E]">
          {tr(lang, 'Aucune mission active pour le moment.', 'No active mission right now.')}
        </div>
      ) : (
        <div className="space-y-4">
          {myActiveRides.map((ride) => (
            <div key={ride.id} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#C81E2B]">{RIDE_STATUS_LABELS[ride.status][lang]} · {formatFcfa(ride.fareFcfa)}</p>
                <h3 className="text-base font-bold text-[#121915]">{ride.pickupLabel} → {ride.dropoffLabel}</h3>
              </div>
              <MapsWorkspace
                pickup={{ lat: ride.pickupLat, lng: ride.pickupLng, label: ride.pickupLabel }}
                dropoff={{ lat: ride.dropoffLat, lng: ride.dropoffLng, label: ride.dropoffLabel }}
                driverPoint={lastDriverPos}
                pinMode={null}
                onMapPick={() => undefined}
                lang={lang}
                online={online}
                heightClass="h-[230px]"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busyId === ride.id} onClick={() => void sendLivePosition('ride', ride.id, ride.clientId, ride.pickupLat, ride.pickupLng)} className="min-h-[44px] px-4 rounded-xl bg-[#FEF8DF] border border-[#F2C200] text-[#121915] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Navigation className="w-4 h-4" />
                  {tr(lang, 'Envoyer GPS', 'Send GPS')}
                </button>
                {ride.status === 'accepted' && (
                  <button type="button" onClick={async () => { await advanceRideStatus(ride.id, 'in_progress'); await onRefreshData(); }} className="min-h-[44px] px-4 rounded-xl bg-[#008A3E] text-white text-xs font-semibold cursor-pointer">
                    {tr(lang, 'Démarrer', 'Start')}
                  </button>
                )}
                {(ride.status === 'arriving' || ride.status === 'in_progress') && (
                  <button type="button" onClick={async () => { await advanceRideStatus(ride.id, 'completed', { paymentStatus: 'paid' }); await onRefreshData(); }} className="min-h-[44px] px-4 rounded-xl bg-[#121915] text-white text-xs font-semibold cursor-pointer">
                    {tr(lang, 'Terminer & encaisser', 'Complete & paid')}
                  </button>
                )}
              </div>
            </div>
          ))}

          {myActiveOrders.map((order) => (
            <div key={order.id} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#008A3E]">{ORDER_STATUS_LABELS[order.status][lang]} · {formatFcfa(order.deliveryFeeFcfa)}</p>
                <h3 className="text-base font-bold text-[#121915]">{order.itemSummary}</h3>
                <p className="text-xs text-[#4A554E]">{order.pickupLabel} → {order.dropoffLabel}</p>
              </div>
              <MapsWorkspace
                pickup={{ lat: order.pickupLat, lng: order.pickupLng, label: order.pickupLabel }}
                dropoff={{ lat: order.dropoffLat, lng: order.dropoffLng, label: order.dropoffLabel }}
                driverPoint={lastDriverPos}
                pinMode={null}
                onMapPick={() => undefined}
                lang={lang}
                online={online}
                heightClass="h-[230px]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={busyId === order.id} onClick={() => void sendLivePosition('order', order.id, order.clientId, order.pickupLat, order.pickupLng)} className="min-h-[44px] px-4 rounded-xl bg-[#FEF8DF] border border-[#F2C200] text-[#121915] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Navigation className="w-4 h-4" />
                  {tr(lang, 'Envoyer GPS', 'Send GPS')}
                </button>
                {order.status === 'assigned' && (
                  <button type="button" onClick={async () => { await advanceOrderStatus(order.id, 'in_transit'); await onRefreshData(); }} className="min-h-[44px] px-4 rounded-xl bg-[#008A3E] text-white text-xs font-semibold cursor-pointer">
                    {tr(lang, 'Colis récupéré', 'Picked up')}
                  </button>
                )}
                {order.status === 'in_transit' && (
                  <>
                    <div className="flex items-center gap-1.5 bg-[#F8F9F7] border border-[#D4DAD2] rounded-xl px-2.5">
                      <KeyRound className="w-4 h-4 text-[#9A6F00]" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={otpInputs[order.id] ?? ''}
                        onChange={(e) => setOtpInputs((prev) => ({ ...prev, [order.id]: e.target.value }))}
                        placeholder="OTP"
                        className="w-16 min-h-[42px] bg-transparent text-sm font-mono font-bold focus:outline-none tabular-nums"
                      />
                    </div>
                    <button type="button" disabled={busyId === order.id} onClick={() => void handleCompleteOrderWithOtp(order)} className="min-h-[44px] px-4 rounded-xl bg-[#121915] text-white text-xs font-semibold cursor-pointer disabled:opacity-60">
                      {tr(lang, 'Valider remise', 'Verify & deliver')}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
