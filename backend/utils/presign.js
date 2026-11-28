'use strict';

/**
 * presign.js — Universal presigned-URL generator for Cloudflare R2
 *
 * On Vercel serverless the request body is capped at 4.5 MB (Hobby) /
 * 250 MB (Pro).  For ANY file larger than ~4 MB (exercise GIFs, app
 * builds, file-replacer frames, etc.) the client must upload directly
 * to R2 using a presigned PUT URL that this module generates.
 *
 * Flow:
 *   1. Client POSTs  { filename, fileType, fileSize, folder }  to
 *      /api/admin/presign-upload  (or any route that calls getPresignedUploadUrl)
 *   2. Server returns { uploadUrl, fileKey, fileUrl, expiresIn }
 *   3. Client PUTs the file binary directly to uploadUrl  (no Vercel involved)
 *   4. Client continues its original API call with  { file_key, file_url, file_size }
 *      instead of a multipart body — the server just records the R2 key in the DB.
 */

const { PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl }     = require('@aws-sdk/s3-request-presigner');
const { s3 }               = require('./upload');

// Allowed folders — mirrors the folder logic in upload.js
const ALLOWED_FOLDERS = new Set([
  'physique', 'daily', 'meals', 'builds', 'file-replacer',
  'exercises', 'categories', 'body_parts', 'equipment',
  'targets', 'muscle_groups', 'secondary_muscles', 'site-images', 'onboarding',
]);

// File-size caps per folder (bytes).  Vercel Hobby is 4.5 MB for inline uploads;
// presigned uploads bypass Vercel entirely so the limit is effectively R2's max (5 TB).
const FOLDER_SIZE_LIMITS = {
  builds:            1024 * 1024 * 1024,       // 1 GB  (APK / AAB)
  exercises:         200  * 1024 * 1024,        // 200 MB (GIFs)
  'file-replacer':   200  * 1024 * 1024,        // 200 MB (reference GIFs / frames)
  physique:          20   * 1024 * 1024,         // 20 MB
  daily:             20   * 1024 * 1024,
  meals:             20   * 1024 * 1024,
  'site-images':     10   * 1024 * 1024,
  default:           10   * 1024 * 1024,
};

/**
 * Generate a presigned PUT URL for direct-to-R2 upload.
 *
 * @param {object} opts
 * @param {string} opts.filename    - Original filename (used only for extension)
 * @param {string} opts.folder      - R2 folder key (must be in ALLOWED_FOLDERS)
 * @param {string} [opts.fileType]  - MIME type; auto-detected from extension if omitted
 * @param {number} [opts.fileSize]  - Byte count; validated against per-folder cap
 * @param {number} [opts.expiresIn] - Seconds until URL expires (default 2 h)
 * @returns {Promise<{ uploadUrl, fileKey, fileUrl, expiresIn }>}
 */
async function getPresignedUploadUrl({ filename, folder, fileType, fileSize, expiresIn = 7200 }) {
  if (!filename) throw Object.assign(new Error('filename is required'), { statusCode: 400 });
  if (!folder || !ALLOWED_FOLDERS.has(folder)) {
    throw Object.assign(new Error(`Invalid folder "${folder}". Allowed: ${[...ALLOWED_FOLDERS].join(', ')}`), { statusCode: 400 });
  }

  const sizeLimit = FOLDER_SIZE_LIMITS[folder] ?? FOLDER_SIZE_LIMITS.default;
  if (fileSize && fileSize > sizeLimit) {
    const mb = Math.round(sizeLimit / 1024 / 1024);
    throw Object.assign(new Error(`File exceeds ${mb} MB limit for folder "${folder}"`), { statusCode: 400 });
  }

  const ext = (filename.split('.').pop() || 'bin').toLowerCase();
  const contentType = fileType || guessMimeType(ext);
  const key = `spotme/${folder}/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;

  const command = new PutObjectCommand({
    Bucket:      process.env.CLOUDFLARE_R2_BUCKET,
    Key:         key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn });
  const fileUrl   = `${process.env.CLOUDFLARE_R2_PUBLIC_URL}/${key}`;

  return { uploadUrl, fileKey: key, fileUrl, expiresIn };
}

function guessMimeType(ext) {
  const map = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    gif: 'image/gif',  webp: 'image/webp', svg: 'image/svg+xml',
    mp4: 'video/mp4',  mov: 'video/quicktime',
    apk: 'application/vnd.android.package-archive',
    aab: 'application/octet-stream',
  };
  return map[ext] || 'application/octet-stream';
}

module.exports = { getPresignedUploadUrl, ALLOWED_FOLDERS, FOLDER_SIZE_LIMITS };
