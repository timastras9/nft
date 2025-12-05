import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const collectionsDir = path.join(__dirname, '../../collections');

// Ensure collections directory exists
await fs.mkdir(collectionsDir, { recursive: true });

// List all collections
router.get('/', async (req, res) => {
  try {
    const entries = await fs.readdir(collectionsDir, { withFileTypes: true });
    const collections = [];

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const configPath = path.join(collectionsDir, entry.name, 'config.json');
        try {
          const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));
          collections.push({
            slug: entry.name,
            ...config,
          });
        } catch {
          collections.push({
            slug: entry.name,
            name: entry.name,
            status: 'unconfigured',
          });
        }
      }
    }

    res.json({ collections });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single collection
router.get('/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    const configPath = path.join(collectionPath, 'config.json');

    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));
    const layersPath = path.join(collectionPath, 'layers');
    const outputPath = path.join(collectionPath, 'output');

    let layers = [];
    let generated = 0;

    try {
      const layerFolders = await fs.readdir(layersPath, { withFileTypes: true });
      layers = layerFolders.filter(d => d.isDirectory()).map(d => d.name);
    } catch {}

    try {
      const images = await fs.readdir(path.join(outputPath, 'images'));
      generated = images.filter(f => f.endsWith('.png')).length;
    } catch {}

    res.json({
      slug: req.params.slug,
      ...config,
      layers,
      generated,
    });
  } catch (error) {
    res.status(404).json({ error: 'Collection not found' });
  }
});

// Create new collection
router.post('/', async (req, res) => {
  try {
    const {
      name,
      slug,
      description,
      size = 10000,
      royaltyBps = 500,
      royaltyAddress,
      externalUrl,
    } = req.body;

    const collectionSlug = slug || name.toLowerCase().replace(/\s+/g, '-');
    const collectionPath = path.join(collectionsDir, collectionSlug);

    // Create directory structure
    await fs.mkdir(path.join(collectionPath, 'layers'), { recursive: true });
    await fs.mkdir(path.join(collectionPath, 'output', 'images'), { recursive: true });
    await fs.mkdir(path.join(collectionPath, 'output', 'metadata'), { recursive: true });

    // Save config
    const config = {
      name,
      description,
      size,
      royaltyBps,
      royaltyAddress,
      externalUrl,
      createdAt: new Date().toISOString(),
      status: 'created',
    };

    await fs.writeFile(
      path.join(collectionPath, 'config.json'),
      JSON.stringify(config, null, 2)
    );

    res.json({
      slug: collectionSlug,
      ...config,
      message: 'Collection created. Add layers to the layers/ folder.',
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update collection config
router.put('/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    const configPath = path.join(collectionPath, 'config.json');

    const existing = JSON.parse(await fs.readFile(configPath, 'utf-8'));
    const updated = {
      ...existing,
      ...req.body,
      updatedAt: new Date().toISOString(),
    };

    await fs.writeFile(configPath, JSON.stringify(updated, null, 2));
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete collection
router.delete('/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    await fs.rm(collectionPath, { recursive: true });
    res.json({ message: 'Collection deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
