import "dotenv/config";
import express from "express";
import { registerRoutes } from "../server/routes";

const app = express();
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: false }));

let initialized: Promise<void> | null = null;

function ensureInitialized() {
  if (!initialized) {
    initialized = registerRoutes(app).then(() => undefined);
  }
  return initialized;
}

export default async function handler(req: any, res: any) {
  await ensureInitialized();
  return app(req, res);
}
