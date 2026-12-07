/**
 * Comprueba el comportamiento de las utilidades de fusión de geometría con
 * entradas límite, y valida que los constructores de la nave produzcan
 * geometrías válidas.
 */
import { describe, expect, it } from 'vitest';
import { mergedBoxes, trussSpecs } from '@/scene/factory/geometry';

describe('fusión de geometrías', () => {
  it('una lista vacía no revienta con "reading index"', () => {
    let message = '';
    try {
      mergedBoxes([]);
    } catch (error) {
      message = (error as Error).message;
    }
    console.log('[merge-vacio]', message);
    expect(message).not.toMatch(/reading 'index'/);
  });

  it('fusiona cerchas completas', () => {
    const geometry = mergedBoxes(trussSpecs(0, 31, 9.5));
    expect(geometry).toBeDefined();
  });

  it('fusiona muros y suelos', () => {
    const geometry = mergedBoxes([
      { size: [10, 2, 0.3], position: [0, 1, 0] },
      { size: [0.3, 5, 8], position: [4, 2.5, 0] },
    ]);
    expect(geometry).toBeDefined();
  });
});
