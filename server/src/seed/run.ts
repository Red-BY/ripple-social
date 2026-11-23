import { prisma } from "../lib/prisma.js";
import { seedDatabase } from "./seed.js";

// `pnpm seed`: runs on every deploy, and seeds only a database with no Users.
try {
  const usernames = await seedDatabase();
  console.log(
    usernames.length > 0
      ? `Seeded ${usernames.length} Users; they sign in with the password in README.md.`
      : "Skipped seeding: the database already has Users.",
  );
} finally {
  await prisma.$disconnect();
}
