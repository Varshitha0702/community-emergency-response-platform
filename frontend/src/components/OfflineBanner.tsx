import React, { useState, useEffect } from 'react';
import { WifiOff, AlertTriangle, RefreshCw } from 'lucide-react';

export const useNetworkStatus = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useNetworkStatus();
  const [reconnecting, setReconnecting] = useState(false);

  if (isOnline) {
    return null;
  }

  const handleRetry = () => {
    setReconnecting(true);
    setTimeout(() => {
      setReconnecting(false);
      window.location.reload();
    }, 800);
  };

  return (
    <div
      role="alert"
      className="bg-amber-600 text-white px-4 py-2.5 shadow-md sticky top-0 z-50 flex items-center justify-between text-xs sm:text-sm border-b border-amber-700 animate-slideDown"
    >
      <div className="flex items-center gap-2 max-w-4xl">
        <div className="p-1 bg-amber-700/80 rounded-md shrink-0">
          <WifiOff className="w-4 h-4 text-white" />
        </div>
        <div>
          <span className="font-bold">Offline Mode:</span>{' '}
          <span className="text-amber-100">
            Network connection lost. Viewing cached incident &amp; notification logs. Live emergency dispatch and mutations are paused.
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 ml-3 shrink-0">
        <button
          onClick={handleRetry}
          disabled={reconnecting}
          className="bg-white/20 hover:bg-white/30 text-white font-semibold px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${reconnecting ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Retry</span>
        </button>
      </div>
    </div>
  );
};
