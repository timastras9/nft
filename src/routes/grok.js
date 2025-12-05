import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import grok from '../services/grok.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const collectionsDir = path.join(__dirname, '../../collections');

// Generate new jokes with Grok
router.post('/generate', async (req, res) => {
  try {
    const { count = 10, theme = null } = req.body;

    console.log(`Generating ${count} jokes${theme ? ` about ${theme}` : ''}...`);
    const jokes = await grok.generateJokes(count, theme);

    res.json({
      message: `Generated ${jokes.length} jokes`,
      jokes,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generate themed batch of jokes
router.post('/generate-batch', async (req, res) => {
  try {
    const { themes } = req.body;

    const jokes = await grok.generateThemedBatch(themes);

    res.json({
      message: `Generated ${jokes.length} jokes across themes`,
      jokes,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generate and add jokes to a collection
router.post('/add-to-collection/:slug', async (req, res) => {
  try {
    const { count = 10, theme = null } = req.body;
    const jokesPath = path.join(collectionsDir, req.params.slug, 'jokes.json');

    // Load existing jokes
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));
    const existingCount = data.jokes.length;

    // Generate new jokes
    console.log(`Generating ${count} new jokes for ${req.params.slug}...`);
    const newJokes = await grok.generateJokes(count, theme);

    // Add IDs and append
    const jokesWithIds = newJokes.map((joke, i) => ({
      id: existingCount + i + 1,
      ...joke,
    }));

    data.jokes.push(...jokesWithIds);

    // Save updated jokes
    await fs.writeFile(jokesPath, JSON.stringify(data, null, 2));

    res.json({
      message: `Added ${jokesWithIds.length} jokes to ${req.params.slug}`,
      totalJokes: data.jokes.length,
      newJokes: jokesWithIds,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generate a large batch for a collection (50+ jokes)
router.post('/expand-collection/:slug', async (req, res) => {
  try {
    const { targetCount = 100 } = req.body;
    const jokesPath = path.join(collectionsDir, req.params.slug, 'jokes.json');

    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));
    const currentCount = data.jokes.length;
    const neededJokes = targetCount - currentCount;

    if (neededJokes <= 0) {
      return res.json({
        message: `Collection already has ${currentCount} jokes`,
        totalJokes: currentCount,
      });
    }

    console.log(`Expanding collection from ${currentCount} to ${targetCount} jokes...`);

    // Generate in themed batches for variety
    const themes = [
      'Windows updates and reboots',
      'Linux terminal and command line',
      'Blue Screen of Death',
      'sudo and root permissions',
      'package managers and dependencies',
      'distro hopping and Arch Linux',
      'vim and text editors',
      'compiling from source',
      'driver and hardware issues',
      'WSL and cross-platform',
      'open source vs proprietary',
      'system crashes and freezes',
      'registry vs config files',
      'Clippy and Microsoft assistants',
      'kernel panics and errors',
    ];

    const allNewJokes = [];
    let themeIndex = 0;

    while (allNewJokes.length < neededJokes) {
      const batchSize = Math.min(10, neededJokes - allNewJokes.length);
      const theme = themes[themeIndex % themes.length];

      console.log(`Batch ${themeIndex + 1}: Generating ${batchSize} jokes about "${theme}"...`);

      try {
        const jokes = await grok.generateJokes(batchSize, theme);
        allNewJokes.push(...jokes);
      } catch (error) {
        console.error(`Batch failed: ${error.message}`);
      }

      themeIndex++;

      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    // Add IDs and append
    const jokesWithIds = allNewJokes.slice(0, neededJokes).map((joke, i) => ({
      id: currentCount + i + 1,
      ...joke,
    }));

    data.jokes.push(...jokesWithIds);
    await fs.writeFile(jokesPath, JSON.stringify(data, null, 2));

    res.json({
      message: `Expanded collection to ${data.jokes.length} jokes`,
      added: jokesWithIds.length,
      totalJokes: data.jokes.length,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create variations of existing jokes
router.post('/variations/:slug/:jokeId', async (req, res) => {
  try {
    const jokesPath = path.join(collectionsDir, req.params.slug, 'jokes.json');
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));

    const jokeId = parseInt(req.params.jokeId);
    const originalJoke = data.jokes.find(j => j.id === jokeId);

    if (!originalJoke) {
      return res.status(404).json({ error: 'Joke not found' });
    }

    const variations = await grok.improviseJoke(originalJoke);

    res.json({
      original: originalJoke,
      variations,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Review/moderate jokes (list jokes for manual review)
router.get('/review/:slug', async (req, res) => {
  try {
    const jokesPath = path.join(collectionsDir, req.params.slug, 'jokes.json');
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));

    // Return jokes grouped by category for easy review
    const byCategory = {
      microsoft: data.jokes.filter(j => j.category === 'microsoft'),
      linux: data.jokes.filter(j => j.category === 'linux'),
    };

    res.json({
      total: data.jokes.length,
      byCategory,
      stats: {
        microsoft: byCategory.microsoft.length,
        linux: byCategory.linux.length,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete a joke by ID
router.delete('/joke/:slug/:jokeId', async (req, res) => {
  try {
    const jokesPath = path.join(collectionsDir, req.params.slug, 'jokes.json');
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));

    const jokeId = parseInt(req.params.jokeId);
    const index = data.jokes.findIndex(j => j.id === jokeId);

    if (index === -1) {
      return res.status(404).json({ error: 'Joke not found' });
    }

    const removed = data.jokes.splice(index, 1)[0];
    await fs.writeFile(jokesPath, JSON.stringify(data, null, 2));

    res.json({
      message: 'Joke removed',
      removed,
      remaining: data.jokes.length,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
