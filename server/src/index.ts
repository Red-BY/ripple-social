import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT) || 8080;

// Present after `pnpm build` (and on Render); in development Vite serves the client instead.
const builtClient = path.join(import.meta.dirname, "..", "..", "client", "dist");
const app = createApp(fs.existsSync(builtClient) ? { clientDistDir: builtClient } : {});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
