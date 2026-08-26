import { registerSW } from "virtual:pwa-register";
import { usePwaStore } from "./store/pwa";

/**
 * Register the bench's service worker (TDD §6, plan Sprint 4.4). Vite emits `sw.js` only in a
 * production build, so under `pnpm dev` this registers nothing — verify airplane mode against
 * `pnpm build` + `vite preview`. `registerType: "prompt"` in vite.config.ts: a new build never
 * reloads a session out from under a technician; it waits for "Reload for the update".
 */
export function registerBench(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  // Sessions are the metric's only record (TDD §9): ask the browser not to evict IndexedDB under storage pressure.
  void navigator.storage?.persist?.().catch(() => undefined);
  usePwaStore.setState({ cached: navigator.serviceWorker.controller !== null });
  const update = registerSW({
    immediate: true,
    onOfflineReady: () => usePwaStore.setState({ cached: true }),
    onNeedRefresh: () => usePwaStore.setState({ updateReady: true, applyUpdate: () => void update(true) }),
    onRegisterError: (err: unknown) => console.error("service worker registration failed", err),
  });
}
