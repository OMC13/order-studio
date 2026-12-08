const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { run, get, all } = require('../database/db');
const { UPLOADS_DIR, uploadPath } = require('../paths');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(UPLOADS_DIR, 'project-files');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

// Get all files for a project
router.get('/project/:projectId', async (req, res) => {
  try {
    const files = await all(
      'SELECT * FROM project_files WHERE project_id = ? ORDER BY created_at DESC',
      [req.params.projectId]
    );
    res.json(files);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload file
router.post('/', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { project_id } = req.body;
    const filePath = `/uploads/project-files/${req.file.filename}`;
    
    const result = await run(
      'INSERT INTO project_files (project_id, name, file_path, file_size, file_type) VALUES (?, ?, ?, ?, ?)',
      [project_id, Buffer.from(req.file.originalname, 'latin1').toString('utf8'), filePath, req.file.size, req.file.mimetype]
    );
    
    const file = await get('SELECT * FROM project_files WHERE id = ?', [result.id]);
    res.status(201).json(file);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Overwrite the content of a text file (used by the in-app editor)
router.put('/:id/content', async (req, res) => {
  try {
    const file = await get('SELECT * FROM project_files WHERE id = ?', [req.params.id]);
    if (!file) return res.status(404).json({ error: 'File not found' });
    const content = typeof req.body.content === 'string' ? req.body.content : '';
    const filePath = uploadPath(file.file_path);
    fs.writeFileSync(filePath, content, 'utf8');
    const size = Buffer.byteLength(content, 'utf8');
    await run('UPDATE project_files SET file_size = ? WHERE id = ?', [size, req.params.id]);
    res.json(await get('SELECT * FROM project_files WHERE id = ?', [req.params.id]));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete file
router.delete('/:id', async (req, res) => {
  try {
    const file = await get('SELECT * FROM project_files WHERE id = ?', [req.params.id]);
    
    if (file) {
      // Delete physical file
      const filePath = uploadPath(file.file_path);
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      
      // Delete from database
      await run('DELETE FROM project_files WHERE id = ?', [req.params.id]);
    }
    
    res.json({ message: 'File deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
