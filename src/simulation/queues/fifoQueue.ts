/**
 * Cola FIFO con capacidad máxima.
 *
 * La capacidad es estructural (no crece): cuando está llena, `push` falla y
 * el motor interpreta esa negativa como bloqueo del proceso aguas arriba.
 */
export class FifoQueue<T> {
  private items: T[] = [];
  private head = 0;

  constructor(private readonly capacity: number) {
    if (!Number.isFinite(capacity) || capacity < 1) {
      throw new Error(`Capacidad de cola inválida: ${capacity}`);
    }
  }

  get length(): number {
    return this.items.length - this.head;
  }

  get maxCapacity(): number {
    return this.capacity;
  }

  get isFull(): boolean {
    return this.length >= this.capacity;
  }

  get isEmpty(): boolean {
    return this.length === 0;
  }

  /** Añade al final. Devuelve false si la cola está llena. */
  push(item: T): boolean {
    if (this.isFull) return false;
    this.items.push(item);
    return true;
  }

  /** Extrae el primero (FIFO). */
  shift(): T | undefined {
    if (this.length === 0) return undefined;
    const value = this.items[this.head];
    this.head += 1;
    this.compact();
    return value;
  }

  peek(): T | undefined {
    return this.length === 0 ? undefined : this.items[this.head];
  }

  clear(): void {
    this.items = [];
    this.head = 0;
  }

  /** Copia de los elementos presentes, en orden FIFO. */
  toArray(): T[] {
    return this.items.slice(this.head);
  }

  /** Elimina la cabecera consumida para no crecer indefinidamente. */
  private compact(): void {
    if (this.head > 64 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
  }
}
