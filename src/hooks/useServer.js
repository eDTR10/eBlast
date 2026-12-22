import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';

// Follows the local eBlast server: what it is doing, whether Facebook is logged in, and the progress of a send.
// Polls fast while the server is busy and slowly otherwise.
export function useServer() {
  const [status, setStatus] = useState(null); // the last answer from /api/status
  const [online, setOnline] = useState(null); // null until the first answer

  const refresh = useCallback(async () => {
    try {
      const s = await api.status();
      setStatus(s);
      setOnline(true);
      return s;
    } catch {
      setOnline(false);
      return null;
    }
  }, []);

  useEffect(() => {
    let timer, alive = true;
    const tick = async () => {
      const s = await refresh();
      if (alive) timer = setTimeout(tick, s && s.busy ? 700 : 3000);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [refresh]);

  return { status, online, refresh };
}
