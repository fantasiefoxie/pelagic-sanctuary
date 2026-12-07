export class Disposables {
  private removers: Array<() => void> = [];

  add(remover: () => void): void {
    this.removers.push(remover);
  }

  listen(target: EventTarget, type: string, handler: EventListenerOrEventListenerObject, options?: AddEventListenerOptions): void {
    target.addEventListener(type, handler, options);
    this.add(() => target.removeEventListener(type, handler, options));
  }

  clear(): void {
    for (const remover of this.removers) remover();
    this.removers.length = 0;
  }
}
