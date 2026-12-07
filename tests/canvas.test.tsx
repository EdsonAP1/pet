// @vitest-environment jsdom
/**
 * Reproducción del fallo de montaje del Canvas de react-three-fiber.
 *
 * En jsdom no hay WebGL, pero el error que buscamos (`reading 'index'`) ocurre
 * durante el render de `CanvasImpl`, antes de crear el contexto gráfico, así
 * que debe reproducirse aquí.
 */
import { describe, expect, it } from 'vitest';

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

Object.assign(globalThis, {
  ResizeObserver: ResizeObserverStub,
  matchMedia: () => ({
    matches: false,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

describe('montaje del Canvas de R3F', () => {
  it('renderiza el Canvas sin lanzar errores', async () => {
    const { createRoot } = await import('react-dom/client');
    const React = await import('react');
    const { Canvas } = await import('@react-three/fiber');
    const { act } = await import('react');

    const container = document.createElement('div');
    container.style.width = '800px';
    container.style.height = '600px';
    document.body.appendChild(container);

    const root = createRoot(container);
    let error: unknown = null;

    try {
      await act(async () => {
        root.render(
          React.createElement(
            Canvas,
            { shadows: true, dpr: [1, 1.75], camera: { position: [1, 2, 3], fov: 42 } },
            React.createElement('mesh', null),
          ),
        );
      });
    } catch (caught) {
      error = caught;
    }

    if (error) {
      console.error('[canvas-error]', error);
    }
    expect(error).toBeNull();
  });
});
