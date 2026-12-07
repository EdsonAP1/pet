/**
 * Cola de eventos ordenada por (tiempo, secuencia de inserción).
 *
 * El desempate por secuencia garantiza un orden FIFO estable cuando dos
 * eventos ocurren en el mismo instante, lo que hace la simulación
 * totalmente reproducible.
 */
export interface ScheduledEvent<T> {
  time: number;
  seq: number;
  data: T;
}

export class EventQueue<T> {
  private heap: ScheduledEvent<T>[] = [];
  private counter = 0;

  get size(): number {
    return this.heap.length;
  }

  get isEmpty(): boolean {
    return this.heap.length === 0;
  }

  /** Inserta un evento y devuelve la referencia programada. */
  push(time: number, data: T): ScheduledEvent<T> {
    const event: ScheduledEvent<T> = { time, seq: this.counter++, data };
    this.heap.push(event);
    this.siftUp(this.heap.length - 1);
    return event;
  }

  peek(): ScheduledEvent<T> | undefined {
    return this.heap[0];
  }

  pop(): ScheduledEvent<T> | undefined {
    const top = this.heap[0];
    if (!top) return undefined;

    const last = this.heap.pop();
    if (last && this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  clear(): void {
    this.heap = [];
    this.counter = 0;
  }

  /** Copia ordenada de los eventos pendientes (útil en pruebas y depuración). */
  toSortedArray(): ScheduledEvent<T>[] {
    return [...this.heap].sort(compareEvents);
  }

  private siftUp(index: number): void {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const current = this.heap[i];
      const parentEvent = this.heap[parent];
      if (!current || !parentEvent || compareEvents(parentEvent, current) <= 0) break;
      this.heap[i] = parentEvent;
      this.heap[parent] = current;
      i = parent;
    }
  }

  private siftDown(index: number): void {
    const length = this.heap.length;
    let i = index;

    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;

      const smallestEvent = this.heap[smallest];
      const leftEvent = this.heap[left];
      const rightEvent = this.heap[right];

      if (left < length && leftEvent && smallestEvent && compareEvents(leftEvent, smallestEvent) < 0) {
        smallest = left;
      }

      const candidate = this.heap[smallest];
      if (right < length && rightEvent && candidate && compareEvents(rightEvent, candidate) < 0) {
        smallest = right;
      }

      if (smallest === i) break;

      const a = this.heap[i];
      const b = this.heap[smallest];
      if (!a || !b) break;
      this.heap[i] = b;
      this.heap[smallest] = a;
      i = smallest;
    }
  }
}

function compareEvents<T>(a: ScheduledEvent<T>, b: ScheduledEvent<T>): number {
  return a.time - b.time || a.seq - b.seq;
}
