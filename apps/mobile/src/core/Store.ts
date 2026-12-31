/** A value the screens can watch. */
export class Store<T> {
  private listeners = new Set<() => void>();

  constructor(private value: T) {}

  getState = (): T => this.value;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  protected set(value: T): void {
    if (value === this.value) return;
    this.value = value;
    this.listeners.forEach((listener) => listener());
  }

  protected forgetListeners(): void {
    this.listeners.clear();
  }
}
