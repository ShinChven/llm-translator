import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { applyCachedTheme } from "./app/theme";
import { SnackbarProvider } from "./m3";
import "./m3/styles/index.css";
import "./styles.css";

applyCachedTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SnackbarProvider defaultDuration={4000}>
      <App />
    </SnackbarProvider>
  </StrictMode>,
);
