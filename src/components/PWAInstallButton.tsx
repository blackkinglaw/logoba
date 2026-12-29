import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { tr } from '../lib/i18n';
import type { AppLanguage } from '../types/logoba';

export function PWAInstallButton({
  lang,
  variant = 'compact',
}: {
  lang: AppLanguage;
  variant?: 'compact' | 'full';
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'w-full min-h-[48px] px-4 rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors'
            : 'min-h-[36px] px-3 rounded-lg bg-[#EBF5EE] hover:bg-[#D7ECE0] text-[#006B30] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{tr(lang, 'Installer Logoba', 'Install Logoba')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'w-full min-h-[48px] px-4 rounded-xl border border-[#D4DAD2] bg-white hover:bg-[#F1F3EF] text-[#121915] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer'
              : 'min-h-[36px] px-3 rounded-lg bg-[#F1F3EF] text-[#121915] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap'
          }
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{tr(lang, 'Installer iOS', 'Install iOS')}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 bg-[#121915]/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-2xl">
              <h3 className="text-lg font-bold text-[#121915]">
                {tr(lang, 'Installer Logoba sur iPhone / iPad', 'Install Logoba on iPhone / iPad')}
              </h3>
              <p className="text-sm text-[#4A554E] leading-relaxed">
                {tr(
                  lang,
                  '1. Touchez le bouton Partager dans la barre Safari.\n2. Sélectionnez « Sur l’écran d’accueil ».',
                  '1. Tap Share in Safari toolbar.\n2. Choose "Add to Home Screen".',
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#008A3E] text-white text-sm font-semibold cursor-pointer"
              >
                {tr(lang, 'Compris', 'Got it')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
