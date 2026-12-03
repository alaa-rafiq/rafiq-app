import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/app.css";
import { applyEasy } from "./lib/easy";
applyEasy();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Make sure a returning visitor gets the newest build: when a new service worker takes control, reload once.
if ("serviceWorker" in navigator) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded || !navigator.serviceWorker.controller) return;
    reloaded = true;
    location.reload();
  });
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.update()));
}
