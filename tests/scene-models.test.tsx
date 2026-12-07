// @vitest-environment jsdom
/**
 * Monta la escena completa sustituyendo el cargador de GLB por un objeto
 * vacío, de modo que todos los componentes de máquinas, operarios y logística
 * lleguen a ejecutar su render (en jsdom los GLB nunca se descargan y el
 * árbol queda suspendido).
 */
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Object3D } from 'three';

vi.mock('@react-three/drei', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@react-three/drei')>();
  const fakeScene = new Object3D();
  fakeScene.name = 'FakeScene';
  return {
    ...actual,
    useGLTF: () => ({ scene: fakeScene.clone(true), nodes: {}, materials: {} }),
    Html: () => null,
  };
});

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });

describe('escena con modelos simulados', () => {
  it('monta todos los componentes de la planta', async () => {
    const { SimulationProvider } = await import('@/hooks/useSimulation');
    const { FactoryScene } = await import('@/scene/factory/FactoryScene');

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
      console.log('[mock-error]', error instanceof Error ? error.message : String(error));
      console.log('[mock-stack]', (error as Error)?.stack?.split('\n').slice(0, 8).join('\n'));
    }
    expect(error).toBeNull();
  });
});
