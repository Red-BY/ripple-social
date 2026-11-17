import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations need Neon's direct (non-pooled) connection; locally both are the same database.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  // Optional (not env(), which throws) so `prisma generate` on `pnpm install`
  // works before server/.env exists; migrate commands still require it.
  ...(url && { datasource: { url } }),
});
