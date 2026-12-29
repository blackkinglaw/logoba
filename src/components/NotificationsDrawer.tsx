import { Bell, Check, X } from 'lucide-react';
import { markNotificationRead } from '../lib/firestoreService';
import { tr } from '../lib/i18n';
import type { AppLanguage, LogobaNotification } from '../types/logoba';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: AppLanguage;
  items: LogobaNotification[];
}

export function NotificationsDrawer({
  open,
  onClose,
  lang,
  items,
}: NotificationsDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#121915]/50 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-white h-full overflow-y-auto p-5 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E1E5DF] pb-4">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#008A3E]" />
            <h2 className="text-lg font-extrabold text-[#121915]">
              {tr(lang, 'Notifications', 'Notifications')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr(lang, 'Fermer', 'Close')}
            className="w-9 h-9 rounded-xl bg-[#F1F3EF] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#4A554E]">
            {tr(lang, 'Aucune notification pour le moment.', 'No notifications yet.')}
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-xl border ${
                  n.isRead
                    ? 'bg-[#F8F9F7] border-[#E1E5DF]'
                    : 'bg-[#EBF5EE]/60 border-[#008A3E]/30'
                } space-y-1.5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#121915]">{n.title}</p>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(n.id)}
                      className="text-xs font-semibold text-[#008A3E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {tr(lang, 'Lu', 'Read')}
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#4A554E] leading-relaxed">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
