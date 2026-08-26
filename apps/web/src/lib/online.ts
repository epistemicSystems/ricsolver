/**
 * Is the bench on the network right now?
 *
 * Every model-assisted card asks this and hides itself when the answer is no (plan Sprint 6.1,
 * 6.2). It is not a resolution concern: `resolve(bundle, evidence)` runs the same in a hangar
 * with no signal, and a shop floor with bad Wi-Fi keeps a bench with a keyboard.
 */
import * as React from "react";

/** `navigator.onLine` as a store, so a card disappears when the network does. */
export function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export const useOnline = (): boolean =>
  React.useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
