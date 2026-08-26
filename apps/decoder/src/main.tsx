import React from "react";
import ReactDOM from "react-dom/client";
import "@resolver/ui/style.css";
import { Decoder } from "./Decoder";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Decoder />
  </React.StrictMode>,
);
