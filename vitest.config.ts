import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Cada archivo levanta su propia D1 en memoria con Miniflare
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
