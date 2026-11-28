'use strict';

const express = require('express');
const router = express.Router();

const adminController = require('./admin.controller');
const authenticateAdmin = require('../../middleware/adminAuth');
const authenticateAdminOrBuildToken = require('../../middleware/adminBuildAuth');
const upload = require('../../utils/upload');
const { validate, schemas } = require('../../middleware/validate');
const { getPresignedUploadUrl } = require('../../utils/presign');

// ─── Universal Presigned Upload URL ───────────────────────────────────────────
// Use this for ANY file > 4 MB (exercise GIFs, APK/AAB builds, file-replacer media).
// Client PUTs directly to R2 — Vercel never touches the file body.
// Body: { filename, folder, fileType?, fileSize? }
// Returns: { uploadUrl, fileKey, fileUrl, expiresIn }
router.post('/presign-upload', authenticateAdminOrBuildToken, async (req, res) => {
  try {
    const { filename, folder, fileType, fileSize } = req.body;
    const result = await getPresignedUploadUrl({ filename, folder, fileType, fileSize });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message || 'Failed to generate upload URL' });
  }
});

// ─── Auth ─────────────────────────────────────────────────────────────────────
router.post('/login', adminController.login);
router.get('/me', authenticateAdmin, adminController.getMe);
router.get('/dashboard', authenticateAdmin, adminController.getDashboard);

// ─── User CRUD ────────────────────────────────────────────────────────────────
router.get('/users', authenticateAdmin, adminController.listUsers);
router.get('/users/:id', authenticateAdmin, adminController.getUser);
router.put('/users/:id', authenticateAdmin, adminController.updateUser);
router.delete('/users/:id', authenticateAdmin, adminController.deleteUser);

// ─── Feedback CRUD ────────────────────────────────────────────────────────────
router.get('/feedback', authenticateAdmin, adminController.listFeedback);
router.delete('/feedback/:id', authenticateAdmin, adminController.deleteFeedback);

// ─── Active Users ─────────────────────────────────────────────────────────────
router.get('/active-users', authenticateAdmin, adminController.getActiveUsers);

// ─── Exercise CRUD ────────────────────────────────────────────────────────────
// Image (< 4 MB) → inline multer-S3 OK.
// GIF (can be > 4 MB) → use presigned flow:
//   1. POST /api/admin/presign-upload { filename, folder:'exercises' } → { uploadUrl, fileKey, fileUrl }
//   2. PUT gif directly to uploadUrl (R2, bypasses Vercel)
//   3. POST /api/admin/exercises with { gif_key, gif_url } in body (no multipart gif field)
// Legacy multipart gif still works for local dev.
const exerciseUploadMiddleware = (req, res, next) => {
  // If gif comes via presigned flow (file_key or gif_key in body), only handle image inline
  const hasPresignedGif = req.body?.gif_key || req.body?.gif_url;
  const fields = hasPresignedGif
    ? [{ name: 'image', maxCount: 1 }]
    : [{ name: 'image', maxCount: 1 }, { name: 'gif', maxCount: 1 }];
  upload.fields(fields)(req, res, next);
};

router.post(
  '/exercises',
  authenticateAdmin,
  exerciseUploadMiddleware,
  validate(schemas.createExercise),
  adminController.createExercise
);

router.put(
  '/exercises/:id',
  authenticateAdmin,
  exerciseUploadMiddleware,
  adminController.updateExercise
);

// ─── Workout Split CRUD (admin templates) ────────────────────────────────────
router.get('/splits', authenticateAdmin, adminController.listSplits);
router.get('/splits/:id', authenticateAdmin, adminController.getSplit);
router.post('/splits', authenticateAdmin, adminController.createSplit);
router.put('/splits/:id', authenticateAdmin, adminController.updateSplit);
router.delete('/splits/:id', authenticateAdmin, adminController.deleteSplit);

// ─── Entity Library CRUD ──────────────────────────────────────────────────────
const entityNameMap = {
  categories: 'categories',
  body_parts: 'body-parts',
  equipment: 'equipment',
  targets: 'targets',
  muscle_groups: 'muscle-groups',
  secondary_muscles: 'secondary-muscles',
};

for (const [table, entityName] of Object.entries(entityNameMap)) {
  router.get(`/${entityName}`, authenticateAdmin, adminController.makeListEntityHandler(table, entityName));
  router.get(`/${entityName}/:id`, authenticateAdmin, adminController.makeGetEntityHandler(table, entityName));
  router.post(`/${entityName}`, authenticateAdmin, upload.single('image'), adminController.makeCreateEntityHandler(table, entityName));
  router.put(`/${entityName}/:id`, authenticateAdmin, upload.single('image'), adminController.makeUpdateEntityHandler(table, entityName));
  router.delete(`/${entityName}/:id`, authenticateAdmin, adminController.makeDeleteEntityHandler(table, entityName));
}

// ─── App Builds ───────────────────────────────────────────────────────────────
router.get('/builds', authenticateAdmin, adminController.listBuilds);
router.get('/builds/:id', authenticateAdmin, adminController.getBuild);
router.post('/builds/presigned-url', authenticateAdminOrBuildToken, adminController.getBuildPresignedUrl);
router.post('/builds', authenticateAdminOrBuildToken, upload.single('build_file'), adminController.createBuild);
router.put('/builds/:id', authenticateAdmin, upload.single('build_file'), adminController.updateBuild);
router.delete('/builds/:id', authenticateAdmin, adminController.deleteBuild);

// ─── Nutrition, Food Database & Analytics ────────────────────────────────────
router.get('/nutrition/foods', authenticateAdmin, adminController.listFoods);
router.post('/nutrition/foods', authenticateAdmin, adminController.createFood);
router.delete('/nutrition/foods/:id', authenticateAdmin, adminController.deleteFood);
router.get('/nutrition/meals', authenticateAdmin, adminController.listMeals);
router.get('/nutrition/analytics', authenticateAdmin, adminController.getNutritionAnalytics);
router.get('/nutrition/recent-meals', authenticateAdmin, adminController.getRecentLoggedMeals);

// ─── Physique Moderation ──────────────────────────────────────────────────────
router.get('/physique', authenticateAdmin, adminController.listPhysique);
router.put('/physique/:id/status', authenticateAdmin, adminController.updatePhysiqueStatus);
router.delete('/physique/:id', authenticateAdmin, adminController.deletePhysique);

// ─── Push Notifications ───────────────────────────────────────────────────────
router.post('/notifications/broadcast', authenticateAdmin, adminController.broadcastPush);
router.get('/notifications/campaigns', authenticateAdmin, adminController.listCampaigns);

// ─── Workouts Activity ────────────────────────────────────────────────────────
router.get('/workouts/sessions', authenticateAdmin, adminController.listWorkouts);
router.put('/workouts/sessions/:id', authenticateAdmin, adminController.updateWorkout);
router.delete('/workouts/sessions/:id', authenticateAdmin, adminController.deleteWorkout);
router.get('/workouts/analytics', authenticateAdmin, adminController.getWorkoutAnalytics);
router.get('/workouts/athlete-exercises', authenticateAdmin, adminController.getAthleteExercises);
router.get('/workouts/exercise-progression', authenticateAdmin, adminController.getAthleteExerciseProgression);

// ─── Phase 2: Onboarding, Habits & User 360 ───────────────────────────────────
router.get('/onboarding/analytics', authenticateAdmin, adminController.getOnboarding);
router.get('/habits/analytics', authenticateAdmin, adminController.getHabits);
router.get('/users/:id/full-profile', authenticateAdmin, adminController.getUser360);

// ─── Phase 3: AI Intelligence, Remote Config & Gamification ───────────────────
router.get('/ai/analytics', authenticateAdmin, adminController.getAiAnalytics);
router.get('/ai/sessions/:id', authenticateAdmin, adminController.getAiSessionDetails);
router.get('/remote-config', authenticateAdmin, adminController.getRemoteConfig);
router.put('/remote-config', authenticateAdmin, adminController.updateRemoteConfig);
router.get('/gamification/analytics', authenticateAdmin, adminController.getGamification);

// ─── AI Config System (Phase 4) ───────────────────────────────────────────────
// The ai-config controller is itself a sub-router.
// Mounting it under /ai/config means all its routes become:
//   /api/admin/ai/config/providers, /ai/config/tasks, /ai/config/usage, etc.
const aiConfigRouter = require('./ai-config.controller');
router.use('/ai/config', authenticateAdmin, aiConfigRouter);

module.exports = router;
