const express = require('express');
const router = express.Router();
const multer = require('multer');
const authenticateAdmin = require('../../middleware/adminAuth');
const upload = require('../../utils/upload');
const fileReplacerController = require('./file-replacer.controller');
const fileReplacerService = require('./file-replacer.service');

// Memory upload for frame PNG/JPG images — these are small (< 4 MB each),
// so they go through Vercel inline and are assembled into a GIF server-side.
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }, // 4 MB per frame
});

router.use(authenticateAdmin);
router.use(async (_req, _res, next) => {
  try { await fileReplacerService.ensureTables(); } catch (_) {}
  next();
});

// ── Frame management (small PNG/JPG images → memory → assembled into GIF) ────
router.post('/exercises/:id/upload-frame', memoryUpload.single('frame'), fileReplacerController.uploadFrame);
router.delete('/exercises/:id/frames/:index', fileReplacerController.deleteFrame);
router.put('/exercises/:id/frames/reorder', fileReplacerController.reorderFrames);

// ── Reference image (< 4 MB image → inline multer-S3) ────────────────────────
router.post('/exercises/:id/upload-reference', upload.single('reference'), fileReplacerController.uploadReference);

// ── GIF generation (server-side, no upload) ───────────────────────────────────
router.post('/exercises/:id/generate-gif', fileReplacerController.generateGif);

// ── Replace media ─────────────────────────────────────────────────────────────
// PRESIGNED FLOW (Vercel-safe):
//   1. Client calls POST /api/admin/presign-upload { filename, folder:'file-replacer' }
//   2. Client PUTs GIF directly to R2 via signed URL (bypasses Vercel)
//   3. Client calls this route with { file_key } in body — no multipart
// LEGACY FALLBACK: still accepts multipart gif field for local/non-Vercel deploys
router.post('/exercises/:id/replace-media',
  (req, res, next) => {
    // If client sent file_key (presigned flow), skip multer entirely
    if (req.body?.file_key || req.query?.file_key) return next();
    upload.single('gif')(req, res, next);
  },
  fileReplacerController.replaceMedia
);

// ── Status & settings ─────────────────────────────────────────────────────────
router.get('/exercises/:id/status', fileReplacerController.getStatus);
router.get('/status', fileReplacerController.getBulkStatus);
router.get('/gif-settings', fileReplacerController.getGifSettings);
router.put('/gif-settings', fileReplacerController.updateGifSettings);

module.exports = router;

