/**
 * Background job lifecycle registry for graceful shutdown coordination.
 * Future async jobs (notifications, cleanup, commission processing) register shutdown hooks here.
 */
export interface BackgroundJobHandle {
  name: string;
  stop: () => Promise<void> | void;
}

export class JobRegistry {
  private readonly handles = new Map<string, BackgroundJobHandle>();

  register(handle: BackgroundJobHandle): void {
    this.handles.set(handle.name, handle);
  }

  unregister(name: string): void {
    this.handles.delete(name);
  }

  async stopAll(): Promise<void> {
    const stops = Array.from(this.handles.values()).map((handle) => Promise.resolve(handle.stop()));
    await Promise.allSettled(stops);
    this.handles.clear();
  }

  size(): number {
    return this.handles.size;
  }
}
