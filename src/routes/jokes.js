import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import jokeGenerator from '../services/joke-generator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const collectionsDir = path.join(__dirname, '../../collections');

// Preview random joke NFT
router.get('/preview/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    await jokeGenerator.loadJokes(collectionPath);
    const result = jokeGenerator.generateOne();

    res.json({
      jokeId: result.jokeId,
      setup: result.setup,
      punchline: result.punchline,
      traits: result.traits,
      image: `data:image/png;base64,${result.image.toString('base64')}`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all jokes
router.get('/list/:slug', async (req, res) => {
  try {
    const jokesPath = path.join(collectionsDir, req.params.slug, 'jokes.json');
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generate joke collection
router.post('/generate/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    const configPath = path.join(collectionPath, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    const size = req.body.size || config.size || 50;

    config.status = 'generating';
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    const result = await jokeGenerator.generateCollection({
      collectionPath,
      size,
      royaltyBps: config.royaltyBps,
      royaltyAddress: config.royaltyAddress,
    });

    config.status = 'generated';
    config.generatedSize = result.size;
    config.generatedAt = new Date().toISOString();
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    res.json({
      message: `Generated ${result.size} joke NFTs`,
      ...result,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add new joke
router.post('/add/:slug', async (req, res) => {
  try {
    const jokesPath = path.join(collectionsDir, req.params.slug, 'jokes.json');
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));

    const newJoke = {
      id: data.jokes.length + 1,
      category: req.body.category || 'neutral',
      setup: req.body.setup,
      punchline: req.body.punchline,
      character: req.body.character || 'terminal',
    };

    data.jokes.push(newJoke);
    await fs.writeFile(jokesPath, JSON.stringify(data, null, 2));

    res.json({ message: 'Joke added', joke: newJoke });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
