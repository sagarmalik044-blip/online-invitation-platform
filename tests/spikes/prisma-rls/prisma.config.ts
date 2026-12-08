// SPIKE ONLY. Prisma 7 keeps the connection URL in this file, not in schema.prisma.
// The URL comes from the environment; nothing is hard-coded and .env is gitignored.
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env["DATABASE_URL"] },
});
