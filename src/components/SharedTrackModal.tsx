import { CheckCircle2, Clock, KeyRound, MapPin, PhoneCall, X } from 'lucide-react';
import { formatFcfa, ORDER_STATUS_LABELS, RIDE_STATUS_LABELS, tr, VEHICLE_LABELS } from '../lib/i18n';
import { getPaymentLabel } from '../lib/payments';
import { MapsWorkspace } from './MapsWorkspace';
import type { AppLanguage, Order, Ride, TrackingPoint } from '../types/logoba';

interface SharedTrackModalProps {
  lang: AppLanguage;
  online: boolean;
  mission: { type: 'order'; data: Order } | { type: 'ride'; data: Ride } | null;
  livePoint: TrackingPoint | null;
  onClose: () => void;
}

const ORDER_STEPS: Array<Order['status']> = [
  'pending',
  'accepted_merchant',
  'ready_pickup',
  'assigned',
  'in_transit',
  'delivered',
];

const RIDE_STEPS: Array<Ride['status']> = [
  'requested',
  'accepted',
  'arriving',
  'in_progress',
  'completed',
];

export function SharedTrackModal({
  lang,
  online,
  mission,
  livePoint,
  onClose,
}: SharedTrackModalProps) {
  if (!mission) return null;

  const isOrder = mission.type === 'order';
  const order = isOrder ? mission.data : null;
  const ride = !isOrder ? mission.data : null;

  const steps = isOrder ? ORDER_STEPS : RIDE_STEPS;
  const currentStatus = isOrder ? order!.status : ride!.status;
  const currentIndex = steps.indexOf(currentStatus as never);

  const pickup = {
    lat: isOrder ? order!.pickupLat : ride!.pickupLat,
    lng: isOrder ? order!.pickupLng : ride!.pickupLng,
    label: isOrder ? order!.pickupLabel : ride!.pickupLabel,
  };
  const dropoff = {
    lat: isOrder ? order!.dropoffLat : ride!.dropoffLat,
    lng: isOrder ? order!.dropoffLng : ride!.dropoffLng,
    label: isOrder ? order!.dropoffLabel : ride!.dropoffLabel,
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#121915]/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#E1E5DF] pb-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#008A3E]">
              {isOrder
                ? `${tr(lang, 'Suivi commande', 'Order tracking')} · ${ORDER_STATUS_LABELS[order!.status][lang]}`
                : `${VEHICLE_LABELS[ride!.vehicleType][lang]} · ${RIDE_STATUS_LABELS[ride!.status][lang]}`}
            </p>
            <h2 className="text-lg font-extrabold text-[#121915]">
              {isOrder ? order!.itemSummary : `${ride!.pickupLabel} → ${ride!.dropoffLabel}`}
            </h2>
            <p className="text-xs text-[#4A554E] tabular-nums">
              {formatFcfa(isOrder ? order!.totalFcfa : ride!.fareFcfa)} ·{' '}
              {getPaymentLabel(isOrder ? order!.paymentMethod : ride!.paymentMethod, lang)}
              {(isOrder ? order!.paymentRef : ride!.paymentRef)
                ? ` · Ref: ${isOrder ? order!.paymentRef : ride!.paymentRef}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr(lang, 'Fermer', 'Close')}
            className="w-9 h-9 rounded-xl bg-[#F1F3EF] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isOrder && order!.deliveryOtp && order!.status !== 'delivered' && order!.status !== 'cancelled' && (
          <div className="p-4 rounded-xl bg-[#FEF8DF] border border-[#F2C200] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-[#121915]">
              <KeyRound className="w-5 h-5 text-[#9A6F00] shrink-0" />
              <div>
                <p className="text-xs font-semibold">
                  {tr(lang, 'Code OTP de remise', 'Handover OTP code')}
                </p>
                <p className="text-xs text-[#4A554E]">
                  {tr(lang, 'À communiquer au livreur à la réception.', 'Share with courier on delivery.')}
                </p>
              </div>
            </div>
            <span className="font-mono text-2xl font-extrabold tracking-widest text-[#121915] tabular-nums">
              {order!.deliveryOtp}
            </span>
          </div>
        )}

        <MapsWorkspace
          pickup={pickup}
          dropoff={dropoff}
          driverPoint={livePoint ? { lat: livePoint.lat, lng: livePoint.lng } : null}
          pinMode={null}
          onMapPick={() => undefined}
          lang={lang}
          online={online}
          heightClass="h-[250px] sm:h-[290px]"
        />

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-[#121915]">
            {tr(lang, 'Étapes en cours', 'Progress timeline')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {steps.map((step, idx) => {
              const done = currentIndex >= idx && currentIndex !== -1;
              const label = isOrder
                ? ORDER_STATUS_LABELS[step as Order['status']][lang]
                : RIDE_STATUS_LABELS[step as Ride['status']][lang];
              return (
                <div
                  key={step}
                  className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold ${
                    done
                      ? 'bg-[#EBF5EE] border-[#008A3E]/30 text-[#006B30]'
                      : 'bg-[#F8F9F7] border-[#E1E5DF] text-[#6A756E]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 shrink-0" />
                  )}
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E1E5DF] text-xs text-[#4A554E]">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#008A3E]" />
            {pickup.label} → {dropoff.label}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <PhoneCall className="w-3.5 h-3.5" />
            {(isOrder ? order!.clientPhoneMasked : ride!.clientPhoneMasked) || '+226 •• •• ••'}
          </span>
        </div>
      </div>
    </div>
  );
}
