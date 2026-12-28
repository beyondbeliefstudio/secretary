import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import App from "./App";
import "./styles.css";

const url = import.meta.env.VITE_CONVEX_URL as string | undefined;

// The service worker carries push notifications; harmless where they aren't supported
if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
const root = createRoot(document.getElementById("root")!);

if (!url) {
  root.render(
    <div className="center-screen">
      <div className="login-card">
        <h1 className="brand">Secretary</h1>
        <p>
          VITE_CONVEX_URL isn't set. Run <code>npx convex dev</code> in the project folder once, then restart{" "}
          <code>npm run dev</code>.
        </p>
      </div>
    </div>,
  );
} else {
  const convex = new ConvexReactClient(url);
  root.render(
    <StrictMode>
      <ConvexProvider client={convex}>
        <App />
      </ConvexProvider>
    </StrictMode>,
  );
}
