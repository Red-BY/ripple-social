import { prisma } from "../src/lib/prisma.js";

/** Empty every table the tests write to, so each test starts from a blank database. */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE "User", "Image", "session" CASCADE`;
}
