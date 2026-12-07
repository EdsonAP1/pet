// @vitest-environment jsdom
/**
 * Comprueba si React expone `_reactInternals` en las instancias de clase.
 *
 * `its-fine` (dependencia de react-three-fiber) lee ese campo para localizar
 * el fiber de React. Si React lo elimina o lo renombra, R3F deja de montar
 * con errores del tipo «Cannot read properties of undefined».
 */
import { describe, expect, it } from 'vitest';
import { Component } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';

class Probe extends Component<{ onReady: (info: Record<string, unknown>) => void }> {
  override componentDidMount(): void {
    const self = this as unknown as Record<string, unknown>;
    this.props.onReady({
      reactVersion: (globalThis as { React?: { version?: string } }).React?.version ?? 'desconocida',
      hasInternals: '_reactInternals' in self,
      keys: Object.keys(self).slice(0, 10),
    });
  }
  override render(): null {
    return null;
  }
}

describe('internos de React usados por its-fine', () => {
  it('expone _reactInternals en el componente de clase', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    let info: Record<string, unknown> = {};

    await act(async () => {
      root.render(<Probe onReady={(value) => (info = value)} />);
    });

    console.log('[probe]', JSON.stringify(info));
    expect(info.hasInternals).toBe(true);
  });
});
