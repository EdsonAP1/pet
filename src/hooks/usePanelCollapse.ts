/**
 * Estado de plegado de los paneles laterales.
 *
 * En pantallas estrechas los paneles arrancan plegados para que la escena 3D
 * quede primero y no tape los controles al usuario. En escritorio el estado
 * se ignora por CSS y los paneles siempre se muestran completos.
 */
import { useEffect, useState } from 'react';

const COMPACT_QUERY = '(max-width: 1180px)';

export function usePanelCollapse() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(COMPACT_QUERY);
    const apply = (): void => setCollapsed(media.matches);
    apply();
    media.addEventListener?.('change', apply);
    return () => media.removeEventListener?.('change', apply);
  }, []);

  return {
    collapsed,
    toggle: () => setCollapsed((value) => !value),
  };
}
