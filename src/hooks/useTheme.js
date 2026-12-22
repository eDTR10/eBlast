import { useEffect, useState } from 'react';

// Light or Dark, saved in this browser. Until one is picked it follows the computer's setting.
export function useTheme() {
  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const [picked, setPicked] = useState(() => document.documentElement.dataset.theme || null);
  const [systemDark, setSystemDark] = useState(!!media && media.matches);

  useEffect(() => {
    if (!media) return;
    const on = () => setSystemDark(media.matches);
    media.addEventListener('change', on);
    return () => media.removeEventListener('change', on);
  }, [media]);

  const theme = picked || (systemDark ? 'dark' : 'light');
  const choose = t => {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('blast:theme', t); } catch { /* not saved */ }
    setPicked(t);
  };
  return [theme, choose];
}
