import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { canAuthenticate } from '@/services/local-auth';

/** segundos en segundo plano tras los que se vuelve a pedir huella o PIN */
export const RELOCK_AFTER_MS = 60_000;

/**
 * Estado del bloqueo: bloqueada al abrir y al volver después de un minuto en segundo plano.
 * Si el dispositivo no tiene ningún bloqueo configurado, no se bloquea (no habría cómo entrar).
 */
export function useAppLock(enabled: boolean) {
  const [locked, setLocked] = useState(enabled);
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    if (!locked) return;
    let alive = true;
    void canAuthenticate().then((ok) => alive && !ok && setLocked(false));
    return () => {
      alive = false;
    };
  }, [locked]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundAt.current = Date.now();
      } else if (state === 'active' && backgroundAt.current !== null) {
        const away = Date.now() - backgroundAt.current;
        backgroundAt.current = null;
        if (enabled && away >= RELOCK_AFTER_MS) setLocked(true);
      }
    });
    return () => sub.remove();
  }, [enabled]);

  const unlock = useCallback(() => setLocked(false), []);
  // apagar el ajuste desbloquea; al activarlo no se bloquea en el acto (ya se autenticó para activarlo)
  return { locked: enabled && locked, unlock };
}
