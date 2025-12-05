import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import generator from '../services/generator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const collectionsDir = path.join(__dirname, '../../collections');

// Preview random generation
router.get('/preview/:slug', async (req, res) => {
  try {
    const layersDir = path.join(collectionsDir, req.params.slug, 'layers');
    const result = await generator.previewRandom(layersDir);

    res.json({
      dna: result.dna,
      traits: result.traits,
      image: `data:image/png;base64,${result.image.toString('base64')}`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get layers info
router.get('/layers/:slug', async (req, res) => {
  try {
    const layersDir = path.join(collectionsDir, req.params.slug, 'layers');
    const layers = await generator.loadLayers(layersDir);

    res.json({
      layers: layers.map(l => ({
        name: l.name,
        folder: l.folder,
        traits: l.traits.map(t => ({
          name: t.name,
          file: t.file,
          weight: t.weight,
        })),
      })),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get rarity report
router.get('/rarity/:slug', async (req, res) => {
  try {
    const layersDir = path.join(collectionsDir, req.params.slug, 'layers');
    await generator.loadLayers(layersDir);
    const report = generator.getRarityReport();
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generate full collection
router.post('/generate/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    const configPath = path.join(collectionPath, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    const size = req.body.size || config.size || 100;

    // Update status
    config.status = 'generating';
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    const result = await generator.generateCollection({
      layersDir: path.join(collectionPath, 'layers'),
      outputDir: path.join(collectionPath, 'output'),
      size,
      name: config.name,
      description: config.description,
      externalUrl: config.externalUrl,
      royaltyBps: config.royaltyBps,
      royaltyAddress: config.royaltyAddress,
    });

    // Update status
    config.status = 'generated';
    config.generatedSize = result.size;
    config.generatedAt = new Date().toISOString();
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    res.json({
      message: `Generated ${result.size} NFTs`,
      ...result,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generate single (for testing)
router.post('/generate-one/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    const layersDir = path.join(collectionPath, 'layers');
    const result = await generator.generateOne(layersDir);

    res.json({
      dna: result.dna,
      traits: result.traits,
      image: `data:image/png;base64,${result.image.toString('base64')}`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
