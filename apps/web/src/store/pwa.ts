import { create } from "zustand";

/**
 * Offline status (TDD §6: the bench is a PWA with the data bundled and cached). Written only by
 * `registerBench()` in ../pwa.ts; the screens read it. Nothing here touches the network.
 */
export interface PwaState {
  /** The shell and the bundled family data sit in the service worker's cache: the bench opens in airplane mode. */
  cached: boolean;
  /** A newer build is installed and waiting. It is never applied mid-session; the technician reloads between sessions. */
  updateReady: boolean;
  applyUpdate: () => void;
}

export const usePwaStore = create<PwaState>()(() => ({ cached: false, updateReady: false, applyUpdate: () => undefined }));
