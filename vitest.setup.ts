// IndexedDB for Dexie under jsdom: the bench store persists sessions through it.
import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Testing Library only auto-registers cleanup when Vitest globals are on.
afterEach(() => cleanup());

// Node 22+ defines an inert localStorage global (no --localstorage-file) that shadows jsdom's,
// and Vitest's jsdom environment never overrides keys Node already owns.
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}
for (const key of ["localStorage", "sessionStorage"] as const) {
  const current = (globalThis as Record<string, unknown>)[key] as Partial<Storage> | undefined;
  if (typeof current?.setItem !== "function") {
    Object.defineProperty(globalThis, key, { value: new MemoryStorage(), configurable: true, writable: true });
  }
}

// jsdom lacks the layout APIs that Radix popovers (via floating-ui) and the diagram viewport touch.
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  (globalThis as unknown as { ResizeObserver: typeof ResizeObserver }).ResizeObserver = ResizeObserver;
}
for (const name of ["hasPointerCapture", "setPointerCapture", "releasePointerCapture", "scrollIntoView"]) {
  if (!(name in Element.prototype)) {
    Object.defineProperty(Element.prototype, name, { value: () => false, configurable: true, writable: true });
  }
}
