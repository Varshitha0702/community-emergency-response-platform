import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X, CheckCircle2, ShieldAlert } from 'lucide-react';

export const PwaReloadPrompt: React.FC = () => {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(registration) {
      if (registration) {
        console.log('[PWA] Service Worker successfully registered:', registration.scope);
      }
    },
    onRegisterError(error) {
      console.warn('[PWA] Service Worker registration failed:', error);
    },
  });

  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  if (!offlineReady && !needRefresh) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Application updates"
      className="fixed bottom-5 right-5 z-50 max-w-sm w-full p-4 bg-slate-900/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-slate-700/80 animate-slideUp text-xs"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 bg-red-600/20 text-red-400 rounded-xl shrink-0 border border-red-500/30">
          {needRefresh ? (
            <ShieldAlert className="w-5 h-5 text-red-400" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          )}
        </div>

        <div className="flex-1 space-y-1">
          <h3 className="font-bold text-sm text-white">
            {needRefresh ? 'Update Available' : 'Ready for Offline Use'}
          </h3>
          <p className="text-slate-300 text-[11px] leading-relaxed">
            {needRefresh
              ? 'A newer version of the Community Emergency Response Platform is ready.'
              : 'App shell and emergency contacts cached for offline access.'}
          </p>

          <div className="flex items-center gap-2 pt-2">
            {needRefresh && (
              <button
                type="button"
                onClick={() => updateServiceWorker(true)}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh to Update</span>
              </button>
            )}
            <button
              type="button"
              onClick={close}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg text-xs transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={close}
          className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
          title="Close notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
