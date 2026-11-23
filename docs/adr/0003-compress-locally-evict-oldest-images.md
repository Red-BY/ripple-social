# Compress images locally, evict the oldest when over budget

Images are hosted on Cloudinary's free plan, whose monthly credits are shared between storage, bandwidth, and transformations. To stay inside it we compress every upload on our own server with sharp (auto-rotate, strip metadata, Post images fit within 1280×1280 and avatars 400×400, encoded as WebP; animated GIFs become animated WebP) and serve the stored file as-is, never using Cloudinary's on-the-fly transformations (`f_auto`, `q_auto`, resizing URLs), which would spend credits.

We record each stored image's byte size in our own database and enforce a storage budget (~5 GB). When an upload would exceed it, the oldest Post images, by any author, are deleted from Cloudinary first; the Post keeps its text, Comments, and Likes and shows that its image was removed. Avatars are never evicted, nor are seed data's stock-photo Post images, which are served from elsewhere and record 0 bytes. We track usage ourselves rather than polling Cloudinary's Admin API because that API is rate-limited and its usage figures lag.

## Considered Options

- **Delete expired Guests' content** to reclaim space: rejected, it leaves holes in conversations (see ADR-0002).
- **Cloudinary incoming transformations / `q_auto`**: rejected, they consume transformation credits and make stored size unpredictable.
- **AVIF**: smaller files, but too slow to encode on Render's free-tier CPU.
