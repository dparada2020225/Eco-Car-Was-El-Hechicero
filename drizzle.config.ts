import { defineConfig } from "drizzle-kit";

// Solo genera el SQL de las migraciones en /drizzle.
// Se aplican con wrangler: npm run db:migrar:local / db:migrar:remoto
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
