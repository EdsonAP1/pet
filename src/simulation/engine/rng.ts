/**
 * Generador pseudoaleatorio determinista (mulberry32).
 *
 * Se implementa localmente para garantizar resultados reproducibles entre
 * navegador y Node sin depender de Math.random().
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    // Evita el estado 0, que degenera el generador.
    const normalized = seed >>> 0;
    this.state = normalized === 0 ? 0x9e3779b9 : normalized;
  }

  /** Número uniforme en [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Entero uniforme en [0, maxExclusive). */
  nextInt(maxExclusive: number): number {
    if (maxExclusive <= 0) return 0;
    return Math.floor(this.next() * maxExclusive);
  }

  /** Muestra exponencial con la media indicada (para tiempos entre fallas). */
  exponential(mean: number): number {
    if (mean <= 0) return Number.POSITIVE_INFINITY;
    // 1 - next() nunca es 0, pero se acota por seguridad numérica.
    const u = Math.max(1 - this.next(), Number.EPSILON);
    return -mean * Math.log(u);
  }

  /**
   * Deriva un flujo independiente a partir de una semilla y un índice.
   * Permite que las decisiones de calidad no se vean alteradas por el
   * consumo del flujo de fallas (y viceversa).
   */
  static derive(seed: number, stream: number): Rng {
    const mixed = (seed ^ Math.imul(stream + 1, 0x9e3779b9)) >>> 0;
    return new Rng(mixed);
  }
}
