import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
  root: "frontend",
  plugins: [tailwind()],
  build: { outDir: "../dist/client", emptyOutDir: true },
});
