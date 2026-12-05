import { useEffect, useState } from 'react';

export default function useOnlineStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [changedAt, setChangedAt] = useState(() => Date.now());

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      setChangedAt(Date.now());
    };
    const handleOffline = () => {
      setOnline(false);
      setChangedAt(Date.now());
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { online, changedAt };
}
