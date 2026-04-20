import { Worker } from 'worker_threads';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import os from 'os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class ParallelGifGenerator {
  constructor() {
    this.width = 800;
    this.height = 800;
    this.jokes = [];
    this.numWorkers = Math.max(1, os.cpus().length - 1); // Leave one CPU free

    this.palettes = {
      microsoft: {
        bg: ['#0a0a1a', '#0d0d2b', '#1a0a2e'],
        accent: ['#00d4ff', '#0099ff', '#00ffcc'],
        glow: '#00d4ff',
      },
      linux: {
        bg: ['#0a1a0a', '#0d1f0d', '#1a2e1a'],
        accent: ['#00ff41', '#39ff14', '#00ff00'],
        glow: '#00ff41',
      },
    };
  }

  async loadJokes(collectionPath) {
    const jokesPath = path.join(collectionPath, 'jokes.json');
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));
    this.jokes = data.jokes;
    return this.jokes;
  }

  generateGifInWorker(joke, palette) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(path.join(__dirname, 'gif-worker.js'), {
        workerData: {
          joke,
          palette,
          width: this.width,
          height: this.height,
        },
      });

      worker.on('message', resolve);
      worker.on('error', reject);
      worker.on('exit', (code) => {
        if (code !== 0) {
          reject(new Error(`Worker exited with code ${code}`));
        }
      });
    });
  }

  async generateCollectionParallel(config) {
    const {
      collectionPath,
      size,
      royaltyBps = 500,
      royaltyAddress,
    } = config;

    await this.loadJokes(collectionPath);

    const outputDir = path.join(collectionPath, 'output');
    const imagesDir = path.join(outputDir, 'images');
    const metadataDir = path.join(outputDir, 'metadata');

    await fs.mkdir(imagesDir, { recursive: true });
    await fs.mkdir(metadataDir, { recursive: true });

    const results = [];
    const usedJokes = new Set();
    const tasks = [];

    // Prepare all tasks
    for (let i = 0; i < size; i++) {
      let jokeIndex = null;
      if (usedJokes.size < this.jokes.length) {
        do {
          jokeIndex = Math.floor(Math.random() * this.jokes.length);
        } while (usedJokes.has(jokeIndex));
        usedJokes.add(jokeIndex);
      } else {
        jokeIndex = Math.floor(Math.random() * this.jokes.length);
      }

      const joke = this.jokes[jokeIndex];
      const palette = this.palettes[joke.category] || this.palettes.linux;

      tasks.push({
        tokenId: i,
        joke,
        palette,
        jokeIndex,
      });
    }

    console.log(`Starting parallel generation with ${this.numWorkers} workers for ${size} GIFs...`);
    const startTime = Date.now();

    // Process in batches equal to number of workers
    const batchSize = this.numWorkers;
    let completed = 0;

    for (let batchStart = 0; batchStart < tasks.length; batchStart += batchSize) {
      const batch = tasks.slice(batchStart, batchStart + batchSize);

      const batchResults = await Promise.all(
        batch.map(async (task) => {
          try {
            const result = await this.generateGifInWorker(task.joke, task.palette);

            // Save GIF
            await fs.writeFile(
              path.join(imagesDir, `${task.tokenId}.gif`),
              Buffer.from(result.gif)
            );

            // Create metadata
            const traits = [
              { trait_type: 'Category', value: task.joke.category },
              { trait_type: 'Theme', value: task.joke.category === 'linux' ? 'Neon Green' : 'Cyber Blue' },
              { trait_type: 'Joke ID', value: task.joke.id.toString() },
              { trait_type: 'Format', value: 'Animated GIF' },
              { trait_type: 'Style', value: 'Cyberpunk' },
            ];

            const metadata = {
              name: `OS Wars Joke #${task.tokenId}`,
              description: `${task.joke.setup}\n\n${task.joke.punchline}`,
              image: '',
              animation_url: '',
              attributes: traits,
              properties: {
                setup: task.joke.setup,
                punchline: task.joke.punchline,
                jokeId: task.joke.id,
              },
              seller_fee_basis_points: royaltyBps,
              fee_recipient: royaltyAddress,
            };

            await fs.writeFile(
              path.join(metadataDir, `${task.tokenId}.json`),
              JSON.stringify(metadata, null, 2)
            );

            return {
              tokenId: task.tokenId,
              jokeId: result.jokeId,
              traits,
            };
          } catch (error) {
            console.error(`Error generating token ${task.tokenId}:`, error.message);
            throw error;
          }
        })
      );

      results.push(...batchResults);
      completed += batch.length;

      const elapsed = (Date.now() - startTime) / 1000;
      const rate = completed / elapsed;
      const remaining = (tasks.length - completed) / rate;

      console.log(`Generated ${completed}/${size} GIFs (${rate.toFixed(1)}/sec, ~${remaining.toFixed(0)}s remaining)`);
    }

    const totalTime = (Date.now() - startTime) / 1000;
    console.log(`Completed ${size} GIFs in ${totalTime.toFixed(1)}s (${(size/totalTime).toFixed(1)} GIFs/sec)`);

    return {
      size: results.length,
      imagesDir,
      metadataDir,
      results,
      generationTime: totalTime,
    };
  }
}

export default new ParallelGifGenerator();
