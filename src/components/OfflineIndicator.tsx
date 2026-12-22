import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-40 inline-flex items-center gap-2 rounded-lg bg-alert text-white px-3.5 py-2 text-xs font-semibold shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Sin conexión — usando datos en caché</span>
    </div>
  );
};
