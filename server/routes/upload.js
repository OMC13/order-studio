const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Create uploads directory if it doesn't exist
const { UPLOADS_DIR: uploadsDir } = require('../paths');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for client photos
const clientStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'client-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// Configure multer for project covers
const projectStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'project-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  // Accept images only
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed!'), false);
  }
};

const clientUpload = multer({
  storage: clientStorage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

const projectUpload = multer({
  storage: projectStorage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// Upload client photo
router.post('/client-photo', clientUpload.single('photo'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const photoUrl = `/uploads/${req.file.filename}`;
    res.json({
      message: 'File uploaded successfully',
      photoUrl: photoUrl,
      filename: req.file.filename
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete client photo
router.delete('/client-photo/:filename', (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const filePath = path.join(uploadsDir, filename);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      res.json({ message: 'File deleted successfully' });
    } else {
      res.status(404).json({ error: 'File not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload project cover
router.post('/project-cover', projectUpload.single('cover'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const coverUrl = `/uploads/${req.file.filename}`;
    res.json({
      message: 'File uploaded successfully',
      coverUrl: coverUrl,
      filename: req.file.filename
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete project cover
router.delete('/project-cover/:filename', (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const filePath = path.join(uploadsDir, filename);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      res.json({ message: 'File deleted successfully' });
    } else {
      res.status(404).json({ error: 'File not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generic image upload (signature, stamp, logo…)
const assetUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => cb(null, 'asset-' + Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname)),
  }),
  fileFilter, limits: { fileSize: 8 * 1024 * 1024 },
});
router.post('/asset', assetUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({ url: `/uploads/${req.file.filename}`, filename: req.file.filename });
});

// Copy an image that is already on this computer (used by the MCP server / AI)
router.post('/from-path', (req, res) => {
  try {
    const src = String(req.body?.path || '').trim().replace(/^"|"$/g, '');
    const kind = ['client', 'project', 'asset'].includes(req.body?.kind) ? req.body.kind : 'asset';
    if (!src || !fs.existsSync(src) || !fs.statSync(src).isFile()) return res.status(404).json({ error: 'File not found: ' + src });
    const ext = path.extname(src).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp', '.svg'].includes(ext)) return res.status(400).json({ error: 'Not an image file' });
    if (fs.statSync(src).size > 20 * 1024 * 1024) return res.status(400).json({ error: 'Image is larger than 20MB' });
    const name = `${kind}-${Date.now()}-${Math.round(Math.random() * 1E9)}${ext}`;
    fs.copyFileSync(src, path.join(uploadsDir, name));
    res.json({ url: `/uploads/${name}`, filename: name });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
