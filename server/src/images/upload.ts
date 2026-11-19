import type { RequestHandler } from "express";
import multer from "multer";
import { UNSUPPORTED_IMAGE_MESSAGE } from "./compress.js";

// client/src/lib/images.ts mirrors these limits.
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

class UnsupportedImageTypeError extends Error {}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter(_req, file, accept) {
    if (ACCEPTED_TYPES.has(file.mimetype)) accept(null, true);
    else accept(new UnsupportedImageTypeError());
  },
}).single("image");

/**
 * Reads a multipart form with an optional `image` file (JPEG, PNG, WebP, or GIF, up to 10 MB) into
 * req.file, held in memory, and its other fields into req.body; anything else answers 400.
 * A JSON request passes through untouched.
 */
export const acceptImageUpload: RequestHandler = (req, res, next) => {
  upload(req, res, (error: unknown) => {
    if (!error) {
      next();
    } else if (error instanceof UnsupportedImageTypeError) {
      res.status(400).json({ error: UNSUPPORTED_IMAGE_MESSAGE });
    } else if (error instanceof multer.MulterError) {
      const message =
        error.code === "LIMIT_FILE_SIZE" ? "Images can be at most 10 MB." : "That upload isn't one image. Please try again.";
      res.status(400).json({ error: message });
    } else {
      next(error);
    }
  });
};
