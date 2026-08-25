import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../../App";
import { useSessionStore } from "../../store/session";

/** Mount the whole app (routes and all) at a path, as the browser would. */
export function renderAt(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

/** Empty the store and the IndexedDB mirror between tests. */
export const resetBench = () => useSessionStore.getState().reset();

/** The `data-state` the Diagram wrote on a callout: applicable | undetermined | failed | inactive. */
export const itemState = (itemNo: string): string | null => document.querySelector(`[data-item="${itemNo}"]`)?.getAttribute("data-state") ?? null;

/** A bench pane by its `data-screen-label`. */
export const pane = (label: string): Element | null => document.querySelector(`[data-screen-label="${label}"]`);

export const onlySession = () => {
  const sessions = Object.values(useSessionStore.getState().sessions);
  if (sessions.length !== 1) throw new Error(`expected one session, found ${sessions.length}`);
  return sessions[0]!;
};
