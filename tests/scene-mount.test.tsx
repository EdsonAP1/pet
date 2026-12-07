// @vitest-environment jsdom
/**
 * Monta la escena 3D real (FactoryScene) dentro del proveedor para reproducir
 * el fallo que aparece en el navegador y poder bisecarlo sin recargar a mano.
 */
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SimulationProvider } from '@/hooks/useSimulation';
import { FactoryScene } from '@/scene/factory/FactoryScene';

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });

describe('escena completa', () => {
  it('monta sin lanzar errores', async () => {
    const container = document.createElement('div');
    container.style.width = '1200px';
    container.style.height = '800px';
    document.body.appendChild(container);
    const root = createRoot(container);

    let error: unknown = null;
    try {
      await act(async () => {
        root.render(
          <SimulationProvider>
            <FactoryScene />
          </SimulationProvider>,
        );
      });
    } catch (caught) {
      error = caught;
    }

    if (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log('[escena-error]', message);
      console.log('[escena-stack]', (error as Error)?.stack?.split('\n').slice(0, 6).join('\n'));
    }
    expect(error).toBeNull();
  });
});
