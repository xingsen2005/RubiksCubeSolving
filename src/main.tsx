import { createRoot } from "react-dom/client";
import App from "./App";
import { useCubeStore } from "./app/store";
import "./styles/global.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

createRoot(root).render(<App />);

if (import.meta.env.DEV) {
  (window as unknown as { __CUBE_STORE__: typeof useCubeStore }).__CUBE_STORE__ =
    useCubeStore;
}
