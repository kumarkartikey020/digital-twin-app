const express = require('express');
const multer = require('multer');
const Joi = require('joi');
const fileController = require('../controllers/fileController');
const validate = require('../middlewares/validate');
const { authenticate } = require('../middlewares/auth');

const router = express.Router();
const path = require('path');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
      'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'
    ];
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.jfif', '.pdf', '.doc', '.docx', '.txt'];
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();

    if (allowedMimeTypes.includes(mime) && allowedExtensions.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type or extension. Allowed images: JPG, PNG, WEBP, GIF, AVIF.'), false);
    }
  }
});

const uploadSingle = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large (maximum 10 MB).'
        : (err.message || 'File upload failed.');
      return res.status(400).json({ success: false, error: msg, message: msg });
    }
    return next();
  });
};

const fileIdSchema = Joi.object({
  params: Joi.object({
    id: Joi.string().uuid().required()
  }).required()
});

/**
 * @openapi
 * /files/upload:
 *   post:
 *     summary: Upload a file
 *     tags:
 *       - Files
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: File uploaded
 */
router.post('/upload', authenticate, uploadSingle, fileController.upload);

router.get('/public/:id', validate(fileIdSchema), fileController.getPublicImage);

/**
 * @openapi
 * /files/{id}:
 *   get:
 *     summary: Get file metadata
 *     tags:
 *       - Files
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: File metadata
 */
router.get('/:id', authenticate, validate(fileIdSchema), fileController.getById);

module.exports = router;
