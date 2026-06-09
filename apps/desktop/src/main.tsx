import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles.css";

if (window.location.hash.replace(/^#\/?/, "").startsWith("overlay/")) {
  document.documentElement.classList.add("overlay-document");
  document.body.classList.add("overlay-document");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
