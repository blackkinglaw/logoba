import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { MapMouseEvent } from '@vis.gl/react-google-maps';
import { Layers, Maximize2, Minimize2, Navigation, Store, WifiOff } from 'lucide-react';
import type { AppLanguage, GeoPointLite, Merchant } from '../types/logoba';
import { haversineKm } from '../lib/pricing';
import { CATEGORY_LABELS, tr } from '../lib/i18n';

export interface RouteMetrics {
  distanceKm: number;
  durationMin: number;
  source: 'routes_api' | 'estimate';
}

interface MapsWorkspaceProps {
  pickup: GeoPointLite | null;
  dropoff: GeoPointLite | null;
  driverPoint?: { lat: number; lng: number } | null;
  merchantMarkers?: Merchant[];
  onSelectMerchant?: (merchant: Merchant) => void;
  pinMode: 'pickup' | 'dropoff' | null;
  onMapPick: (lat: number, lng: number) => void;
  onRouteMetrics?: (metrics: RouteMetrics) => void;
  lang: AppLanguage;
  online: boolean;
  heightClass?: string;
  fullBleed?: boolean;
}

const OUAGADOUGOU_CENTER = { lat: 12.3714, lng: -1.5197 };
const BOBO_CENTER = { lat: 11.1771, lng: -4.2979 };

function RouteLayer({
  pickup,
  dropoff,
  onRouteMetrics,
}: {
  pickup: GeoPointLite | null;
  dropoff: GeoPointLite | null;
  onRouteMetrics?: (metrics: RouteMetrics) => void;
}) {
  const map = useMap();
  const routesLibrary = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const onMetricsRef = useRef(onRouteMetrics);
  onMetricsRef.current = onRouteMetrics;

  const requestKey =
    pickup && dropoff
      ? `${pickup.lat.toFixed(5)},${pickup.lng.toFixed(5)}->${dropoff.lat.toFixed(5)},${dropoff.lng.toFixed(5)}`
      : '';

  useEffect(() => {
    const clearPolylines = () => {
      for (const line of polylinesRef.current) {
        line.setMap(null);
      }
      polylinesRef.current = [];
    };

    if (!requestKey || !pickup || !dropoff) {
      clearPolylines();
      return;
    }

    if (!map || !routesLibrary) {
      const estKm = haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng);
      onMetricsRef.current?.({
        distanceKm: estKm,
        durationMin: Math.max(4, Math.round((estKm / 24) * 60)),
        source: 'estimate',
      });
      return;
    }

    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;

    const runRoute = async () => {
      try {
        const { routes } = await routesLibrary.Route.computeRoutes({
          origin: { lat: pickup.lat, lng: pickup.lng },
          destination: { lat: dropoff.lat, lng: dropoff.lng },
          travelMode: 'DRIVING',
          fields: ['path', 'distanceMeters', 'durationMillis'],
        });

        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        clearPolylines();

        const route = routes?.[0];
        if (!route) {
          const estKm = haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng);
          onMetricsRef.current?.({
            distanceKm: estKm,
            durationMin: Math.max(4, Math.round((estKm / 24) * 60)),
            source: 'estimate',
          });
          return;
        }

        const created = route.createPolylines({
          polylineOptions: {
            strokeColor: '#008A3E',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          },
        });
        created.forEach((line) => line.setMap(map));
        polylinesRef.current = created;

        if (route.path && route.path.length > 1) {
          const bounds = new google.maps.LatLngBounds();
          route.path.forEach((pt) => bounds.extend(pt));
          map.fitBounds(bounds, 52);
        }

        const km =
          typeof route.distanceMeters === 'number'
            ? Number(Math.max(0.5, route.distanceMeters / 1000).toFixed(1))
            : haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng);
        const mins =
          typeof route.durationMillis === 'number'
            ? Math.max(2, Math.round(route.durationMillis / 60000))
            : Math.max(4, Math.round((km / 24) * 60));

        onMetricsRef.current?.({
          distanceKm: km,
          durationMin: mins,
          source: 'routes_api',
        });
      } catch (err: unknown) {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        const estKm = haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng);
        onMetricsRef.current?.({
          distanceKm: estKm,
          durationMin: Math.max(4, Math.round((estKm / 24) * 60)),
          source: 'estimate',
        });
      }
    };

    if (!inFlightRef.current || inFlightRef.current.key !== requestKey) {
      inFlightRef.current = { key: requestKey, promise: runRoute() };
    }

    return () => {
      cancelled = true;
    };
    // Primitive dependency only to prevent loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, routesLibrary, requestKey]);

  useEffect(() => {
    return () => {
      for (const line of polylinesRef.current) {
        line.setMap(null);
      }
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function MerchantBoundsHelper({
  merchants,
  enabled,
}: {
  merchants: Merchant[];
  enabled: boolean;
}) {
  const map = useMap();
  const fittedRef = useRef<string>('');
  const key = merchants.map((m) => m.id).sort().join(',');

  useEffect(() => {
    if (!enabled || !map || merchants.length === 0 || fittedRef.current === key) return;
    fittedRef.current = key;
    if (merchants.length === 1) {
      map.panTo({ lat: merchants[0].lat, lng: merchants[0].lng });
      map.setZoom(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    merchants.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
    map.fitBounds(bounds, 56);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, enabled, key]);

  return null;
}

function merchantPinColor(category: Merchant['category']): string {
  if (category === 'pepiniere') return 'bg-[#008A3E] text-white';
  if (category === 'boutique') return 'bg-[#C81E2B] text-white';
  if (category === 'atelier') return 'bg-[#F2C200] text-[#121915]';
  return 'bg-[#121915] text-white';
}

function CityCameraButtons({
  lang,
  mapType,
  onToggleMapType,
  isFullscreen,
  onToggleFullscreen,
}: {
  lang: AppLanguage;
  mapType: 'roadmap' | 'hybrid';
  onToggleMapType: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  const map = useMap();
  if (!map) return null;
  return (
    <div className="flex items-center gap-1.5 flex-wrap justify-end">
      <button
        type="button"
        onClick={onToggleFullscreen}
        title={
          isFullscreen
            ? tr(lang, 'Quitter le plein écran', 'Exit fullscreen')
            : tr(lang, 'Afficher en plein écran', 'Fullscreen map')
        }
        className="px-2.5 py-1.5 rounded-lg bg-[#121915] text-white text-xs font-semibold hover:bg-[#1E2A23] transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 shadow-sm"
      >
        {isFullscreen ? (
          <>
            <Minimize2 className="w-3.5 h-3.5" />
            <span>{tr(lang, 'Réduire', 'Exit')}</span>
          </>
        ) : (
          <>
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{tr(lang, 'Plein écran', 'Fullscreen')}</span>
          </>
        )}
      </button>
      <button
        type="button"
        onClick={onToggleMapType}
        title={tr(lang, 'Basculer Plan / Satellite', 'Toggle Map / Satellite')}
        className="px-2.5 py-1.5 rounded-lg bg-white/95 border border-[#D4DAD2] text-xs font-semibold text-[#121915] hover:bg-[#F1F3EF] transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
      >
        <Layers className="w-3.5 h-3.5 text-[#008A3E]" />
        {mapType === 'hybrid' ? tr(lang, 'Plan', 'Map') : tr(lang, 'Satellite', 'Satellite')}
      </button>
      <button
        type="button"
        onClick={() => {
          map.panTo(OUAGADOUGOU_CENTER);
          map.setZoom(13);
        }}
        className="px-2.5 py-1.5 rounded-lg bg-white/95 border border-[#D4DAD2] text-xs font-semibold text-[#121915] hover:bg-[#F1F3EF] transition-colors cursor-pointer whitespace-nowrap"
      >
        Ouaga
      </button>
      <button
        type="button"
        onClick={() => {
          map.panTo(BOBO_CENTER);
          map.setZoom(13);
        }}
        className="px-2.5 py-1.5 rounded-lg bg-white/95 border border-[#D4DAD2] text-xs font-semibold text-[#121915] hover:bg-[#F1F3EF] transition-colors cursor-pointer whitespace-nowrap"
      >
        Bobo
      </button>
      {navigator.geolocation && (
        <button
          type="button"
          title={tr(lang, 'Ma position GPS', 'My GPS position')}
          onClick={() => {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                map.panTo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                map.setZoom(15);
              },
              () => {
                // Silent if user blocks permission
              },
              { enableHighAccuracy: false, timeout: 5000 },
            );
          }}
          className="w-8 h-8 rounded-lg bg-white/95 border border-[#D4DAD2] flex items-center justify-center text-[#008A3E] hover:bg-[#EBF5EE] cursor-pointer"
        >
          <Navigation className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function MapsWorkspace({
  pickup,
  dropoff,
  driverPoint,
  merchantMarkers = [],
  onSelectMerchant,
  pinMode,
  onMapPick,
  onRouteMetrics,
  lang,
  online,
  heightClass = 'h-[300px] sm:h-[340px]',
  fullBleed = false,
}: MapsWorkspaceProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const [mapReadyError, setMapReadyError] = useState(false);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const handleClick = (ev: MapMouseEvent) => {
    setSelectedMerchant(null);
    const ll = ev.detail.latLng;
    if (!ll) return;
    onMapPick(ll.lat, ll.lng);
  };

  if (!apiKey || !online || mapReadyError) {
    return (
      <div
        className={`${heightClass} w-full rounded-2xl border border-[#D4DAD2] bg-[#F1F3EF] flex flex-col items-center justify-center p-6 text-center gap-3`}
      >
        <WifiOff className="w-6 h-6 text-[#4A554E]" />
        <p className="text-sm font-semibold text-[#121915]">
          {tr(lang, 'Carte hors connexion', 'Map offline')}
        </p>
        <p className="text-xs text-[#4A554E] max-w-xs">
          {tr(
            lang,
            'Le mode basse bande passante reste actif. Vous pouvez saisir vos repères locaux manuellement et les tarifs seront estimés automatiquement.',
            'Low-bandwidth mode stays active. Enter your local landmarks manually and fares will still be estimated.',
          )}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMapReadyError(false);
              onMapPick(OUAGADOUGOU_CENTER.lat, OUAGADOUGOU_CENTER.lng);
            }}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-[#D4DAD2] text-xs font-semibold text-[#121915] cursor-pointer"
          >
            {tr(lang, 'Centrer Ouagadougou', 'Set Ouagadougou')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMapReadyError(false);
              onMapPick(BOBO_CENTER.lat, BOBO_CENTER.lng);
            }}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-[#D4DAD2] text-xs font-semibold text-[#121915] cursor-pointer"
          >
            {tr(lang, 'Centrer Bobo', 'Set Bobo')}
          </button>
        </div>
      </div>
    );
  }

  const initialCenter = pickup
    ? { lat: pickup.lat, lng: pickup.lng }
    : dropoff
      ? { lat: dropoff.lat, lng: dropoff.lng }
      : merchantMarkers.length > 0
        ? { lat: merchantMarkers[0].lat, lng: merchantMarkers[0].lng }
        : OUAGADOUGOU_CENTER;

  const containerClass = isFullscreen
    ? 'fixed inset-0 z-[70] w-screen h-[100dvh] bg-[#EAECE8]'
    : fullBleed
      ? `relative w-full ${heightClass} bg-[#EAECE8]`
      : `relative w-full ${heightClass} rounded-2xl overflow-hidden border border-[#D4DAD2] bg-[#EAECE8]`;

  return (
    <div className={containerClass}>
      <GoogleMap
        defaultCenter={initialCenter}
        defaultZoom={13}
        mapId="DEMO_MAP_ID"
        mapTypeId={mapType}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        onClick={handleClick}
        className="w-full h-full"
      >
        <RouteLayer pickup={pickup} dropoff={dropoff} onRouteMetrics={onRouteMetrics} />
        <MerchantBoundsHelper
          merchants={merchantMarkers}
          enabled={merchantMarkers.length > 0 && !pickup && !dropoff}
        />

        {merchantMarkers.map((merchant) => (
          <AdvancedMarker
            key={merchant.id}
            position={{ lat: merchant.lat, lng: merchant.lng }}
            title={merchant.name}
            onClick={() => setSelectedMerchant(merchant)}
          >
            <button
              type="button"
              className={`px-2 py-1 rounded-full text-[11px] font-bold shadow-md border-2 border-white inline-flex items-center gap-1 cursor-pointer ${merchantPinColor(merchant.category)}`}
            >
              <Store className="w-3 h-3 shrink-0" />
              <span className="max-w-[110px] truncate">{merchant.name}</span>
            </button>
          </AdvancedMarker>
        ))}

        {selectedMerchant && (
          <InfoWindow
            position={{ lat: selectedMerchant.lat, lng: selectedMerchant.lng }}
            onCloseClick={() => setSelectedMerchant(null)}
            pixelOffset={[0, -34]}
          >
            <div className="p-1 max-w-[220px] space-y-1.5 text-[#121915]">
              <p className="text-[11px] font-semibold text-[#008A3E]">
                {CATEGORY_LABELS[selectedMerchant.category]?.[lang] || selectedMerchant.category} · {selectedMerchant.district}
              </p>
              <p className="text-sm font-bold leading-snug">{selectedMerchant.name}</p>
              {selectedMerchant.landmark && (
                <p className="text-xs text-[#4A554E]">{selectedMerchant.landmark}</p>
              )}
              {onSelectMerchant && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectMerchant(selectedMerchant);
                    setSelectedMerchant(null);
                  }}
                  className="mt-1 w-full min-h-[34px] px-3 rounded-lg bg-[#008A3E] text-white text-xs font-semibold cursor-pointer"
                >
                  {tr(lang, 'Voir les articles', 'View products')}
                </button>
              )}
            </div>
          </InfoWindow>
        )}

        {pickup && (
          <AdvancedMarker position={{ lat: pickup.lat, lng: pickup.lng }}>
            <div className="px-2.5 py-1 rounded-full bg-[#008A3E] text-white text-xs font-bold shadow-md border-2 border-white">
              A
            </div>
          </AdvancedMarker>
        )}

        {dropoff && (
          <AdvancedMarker position={{ lat: dropoff.lat, lng: dropoff.lng }}>
            <div className="px-2.5 py-1 rounded-full bg-[#C81E2B] text-white text-xs font-bold shadow-md border-2 border-white">
              B
            </div>
          </AdvancedMarker>
        )}

        {driverPoint && (
          <AdvancedMarker position={{ lat: driverPoint.lat, lng: driverPoint.lng }}>
            <div className="px-2.5 py-1 rounded-full bg-[#F2C200] text-[#121915] text-xs font-bold shadow-md border-2 border-[#121915]">
              {tr(lang, 'Livreur', 'Driver')}
            </div>
          </AdvancedMarker>
        )}
      </GoogleMap>

      <div className="absolute top-3 right-3 z-10 max-w-[calc(100%-24px)]">
        <CityCameraButtons
          lang={lang}
          mapType={mapType}
          onToggleMapType={() => setMapType((t) => (t === 'roadmap' ? 'hybrid' : 'roadmap'))}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((f) => !f)}
        />
      </div>

      {pinMode && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto z-10 bg-[#121915] text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow-lg">
          {pinMode === 'pickup'
            ? tr(lang, 'Touchez la carte pour fixer le point de départ (A).', 'Tap the map to set pickup point (A).')
            : tr(lang, 'Touchez la carte pour fixer la destination (B).', 'Tap the map to set destination (B).')}
        </div>
      )}
    </div>
  );
}
