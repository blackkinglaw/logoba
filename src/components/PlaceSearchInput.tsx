import { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Search, X } from 'lucide-react';
import type { AppLanguage, GeoPointLite } from '../types/logoba';
import { tr } from '../lib/i18n';

interface SuggestionItem {
  id: string;
  mainText: string;
  secondaryText: string;
  rawPrediction: google.maps.places.PlacePrediction;
}

interface PlaceSearchInputProps {
  label: string;
  placeholder: string;
  landmarkPlaceholder: string;
  value: GeoPointLite | null;
  landmarkValue: string;
  onLandmarkChange: (value: string) => void;
  onSelect: (point: GeoPointLite) => void;
  lang: AppLanguage;
  activePinMode: boolean;
  onRequestPinMode: () => void;
}

export function PlaceSearchInput({
  label,
  placeholder,
  landmarkPlaceholder,
  value,
  landmarkValue,
  onLandmarkChange,
  onSelect,
  lang,
  activePinMode,
  onRequestPinMode,
}: PlaceSearchInputProps) {
  const placesLibrary = useMapsLibrary('places');
  const [queryText, setQueryText] = useState(value?.label ?? '');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (value?.label && value.label !== queryText && !open) {
      setQueryText(value.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.label]);

  useEffect(() => {
    const trimmed = queryText.trim();
    if (!open || !placesLibrary || trimmed.length < 3) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const requestKey = `${lang}:${trimmed.toLowerCase()}`;
    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLibrary.AutocompleteSessionToken();
        }
        const { suggestions: rawList } =
          await placesLibrary.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['BF', 'CI', 'ML', 'NE', 'GH', 'TG', 'BJ', 'SN'],
            language: lang === 'fr' ? 'fr' : 'en',
          });

        lastFetchedKeyRef.current = requestKey;
        const mapped: SuggestionItem[] = (rawList ?? [])
          .filter((item) => Boolean(item.placePrediction))
          .slice(0, 5)
          .map((item, idx) => {
            const pred = item.placePrediction!;
            return {
              id: pred.placeId || `pred_${idx}`,
              mainText: pred.mainText?.text || pred.text?.text || '',
              secondaryText: pred.secondaryText?.text || '',
              rawPrediction: pred,
            };
          });
        setSuggestions(mapped);
      } catch (err: unknown) {
        lastFetchedKeyRef.current = requestKey;
        const text = err instanceof Error ? err.message : String(err);
        if (text.includes('429') || text.includes('RESOURCE_EXHAUSTED') || text.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg(
          tr(
            lang,
            'Recherche momentanément indisponible. Vous pouvez placer le point directement sur la carte.',
            'Search unavailable right now. You can drop a pin directly on the map.',
          ),
        );
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 380);

    return () => window.clearTimeout(timer);
  }, [queryText, open, placesLibrary, lang]);

  const handleChooseSuggestion = async (item: SuggestionItem) => {
    setOpen(false);
    setLoading(true);
    setErrorMsg(null);
    try {
      const place = item.rawPrediction.toPlace();
      await place.fetchFields({
        fields: ['location', 'displayName', 'formattedAddress'],
      });
      if (place.location) {
        const chosenLabel = place.displayName || item.mainText || place.formattedAddress || queryText;
        setQueryText(chosenLabel);
        onSelectRef.current({
          lat: place.location.lat(),
          lng: place.location.lng(),
          label: chosenLabel,
          landmark: landmarkValue,
        });
      }
      sessionTokenRef.current = null;
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : String(err);
      if (text.includes('429') || text.includes('RESOURCE_EXHAUSTED')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setErrorMsg(tr(lang, 'Impossible de lire ce lieu. Touchez la carte.', 'Could not resolve this place. Tap the map.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2 relative">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-semibold text-[#121915]">{label}</label>
        <button
          type="button"
          onClick={onRequestPinMode}
          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
            activePinMode
              ? 'bg-[#008A3E] text-white'
              : 'bg-[#F1F3EF] text-[#121915] hover:bg-[#E1E5DF]'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          {activePinMode
            ? tr(lang, 'Touchez la carte', 'Tap map')
            : tr(lang, 'Placer sur carte', 'Pin on map')}
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[#6A756E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={queryText}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 180)}
          onChange={(e) => {
            setQueryText(e.target.value);
            setOpen(true);
            setErrorMsg(null);
          }}
          placeholder={placeholder}
          className="w-full min-h-[48px] pl-10 pr-10 rounded-xl border border-[#D4DAD2] bg-white text-sm text-[#121915] placeholder:text-[#6A756E] focus:border-[#008A3E] focus:outline-none"
        />
        {queryText && (
          <button
            type="button"
            aria-label={tr(lang, 'Effacer', 'Clear')}
            onClick={() => {
              setQueryText('');
              setSuggestions([]);
              lastFetchedKeyRef.current = '';
            }}
            className="w-9 h-9 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-[#6A756E] hover:text-[#121915] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {open && (loading || suggestions.length > 0 || errorMsg) && (
          <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 bg-white border border-[#D4DAD2] rounded-xl shadow-lg overflow-hidden">
            {loading && (
              <div className="px-4 py-3 text-xs text-[#4A554E]">
                {tr(lang, 'Recherche en cours...', 'Searching...')}
              </div>
            )}
            {!loading && errorMsg && (
              <div className="px-4 py-3 text-xs text-[#A01520]">{errorMsg}</div>
            )}
            {!loading &&
              suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void handleChooseSuggestion(item)}
                  className="w-full text-left px-4 py-3 min-h-[48px] hover:bg-[#F1F3EF] transition-colors border-b last:border-b-0 border-[#E1E5DF] cursor-pointer"
                >
                  <p className="text-sm font-medium text-[#121915] truncate">{item.mainText}</p>
                  {item.secondaryText && (
                    <p className="text-xs text-[#4A554E] truncate">{item.secondaryText}</p>
                  )}
                </button>
              ))}
          </div>
        )}
      </div>

      <input
        type="text"
        value={landmarkValue}
        onChange={(e) => onLandmarkChange(e.target.value)}
        placeholder={landmarkPlaceholder}
        maxLength={140}
        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E1E5DF] bg-[#F8F9F7] text-xs sm:text-sm text-[#121915] placeholder:text-[#6A756E] focus:border-[#008A3E] focus:bg-white focus:outline-none"
      />
    </div>
  );
}
