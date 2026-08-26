import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@resolver/ui/style.css";
import "./index.css";
import { AppRoutes } from "./App";
import { registerBench } from "./pwa";
import { useSessionStore } from "./store/session";

const root = ReactDOM.createRoot(document.getElementById("root")!);

// The service worker caches the shell and the bundled data so the bench opens in airplane mode.
registerBench();

// Read the sessions back from IndexedDB before the first render so a reload lands on the same bench state.
useSessionStore
  .getState()
  .hydrate()
  .catch((err: unknown) => console.error("session hydrate failed", err))
  .finally(() =>
    root.render(
      <React.StrictMode>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </React.StrictMode>,
    ),
  );
