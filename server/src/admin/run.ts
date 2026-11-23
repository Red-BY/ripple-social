import { createCloudinaryStorage } from "../images/cloudinary-storage.js";
import { prisma } from "../lib/prisma.js";
import { adminDelete } from "./takedown.js";

// `pnpm admin:delete <post|comment|user> <id|username>`: takes content down from whichever database
// DATABASE_URL names (server/.env, or set inline for production), removing its images from Cloudinary.
// pnpm forwards a literal "--" when the arguments follow one; it isn't an argument.
const args = process.argv.slice(2).filter((arg) => arg !== "--");
if (!process.env.CLOUDINARY_URL) {
  // Rows still go, but any uploaded image files they pointed at would stay in Cloudinary.
  console.warn("CLOUDINARY_URL is not set: uploaded images will be left in Cloudinary. Set it to remove them too.");
}
try {
  const { ok, message } = await adminDelete(createCloudinaryStorage(), args);
  (ok ? console.log : console.error)(message);
  process.exitCode = ok ? 0 : 1;
} finally {
  await prisma.$disconnect();
}
