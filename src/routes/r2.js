import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import r2 from '../services/r2-wrangler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const collectionsDir = path.join(__dirname, '../../collections');

// Check R2 connection
router.get('/status', async (req, res) => {
  try {
    r2.connect();
    res.json({
      connected: true,
      bucket: r2.bucket,
      publicUrl: r2.publicUrl,
    });
  } catch (error) {
    res.status(500).json({
      connected: false,
      error: error.message,
    });
  }
});

// Upload collection to R2
router.post('/upload/:slug', async (req, res) => {
  try {
    const slug = req.params.slug;
    const collectionPath = path.join(collectionsDir, slug);
    const configPath = path.join(collectionPath, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    const imagesDir = path.join(collectionPath, 'output', 'images');
    const metadataDir = path.join(collectionPath, 'output', 'metadata');

    // Check if output exists
    try {
      await fs.access(imagesDir);
      await fs.access(metadataDir);
    } catch {
      return res.status(400).json({
        error: 'Collection not generated yet. Generate the collection first.'
      });
    }

    // Update status
    config.status = 'uploading';
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    const result = await r2.uploadCollection(slug, imagesDir, metadataDir);

    // Update config with R2 info
    config.status = 'uploaded';
    config.storage = {
      type: 'r2',
      baseURI: result.baseURI,
      imagesBaseURI: result.imagesBaseURI,
      uploadedAt: new Date().toISOString(),
    };
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    res.json({
      message: 'Collection uploaded to Cloudflare R2',
      baseURI: result.baseURI,
      imagesBaseURI: result.imagesBaseURI,
      imagesUploaded: result.images.files.length,
      metadataUploaded: result.metadata.files.length,
    });
  } catch (error) {
    console.error('R2 upload error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Upload single file
router.post('/upload-file', async (req, res) => {
  try {
    const { content, key, contentType } = req.body;
    const buffer = Buffer.from(content, 'base64');
    const result = await r2.uploadBuffer(buffer, key, contentType);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
