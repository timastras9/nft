import { createCanvas } from '@napi-rs/canvas';
import fs from 'fs/promises';
import path from 'path';

class JokeGenerator {
  constructor() {
    this.width = 1200;
    this.height = 1200;
    this.jokes = [];
    this.generated = new Set();

    this.backgrounds = {
      windows: ['#0078D4', '#00BCF2', '#FFB900', '#E81123'],
      linux: ['#1793D1', '#FCC624', '#DD4814', '#333333'],
      neutral: ['#2D2D2D', '#1E1E1E', '#252526', '#3C3C3C'],
    };

    this.characters = {
      windows: { emoji: 'W', label: 'Windows' },
      linux: { emoji: 'L', label: 'Linux' },
      tux: { emoji: 'T', label: 'Tux' },
      clippy: { emoji: 'C', label: 'Clippy' },
      terminal: { emoji: '>', label: 'Terminal' },
      bluescreen: { emoji: 'X', label: 'BSOD' },
    };

    this.borders = ['none', 'solid', 'gradient', 'binary'];
    this.fonts = ['bold', 'italic', 'monospace'];
  }

  async loadJokes(collectionPath) {
    const jokesPath = path.join(collectionPath, 'jokes.json');
    const data = JSON.parse(await fs.readFile(jokesPath, 'utf-8'));
    this.jokes = data.jokes;
    return this.jokes;
  }

  selectRandom(array) {
    return array[Math.floor(Math.random() * array.length)];
  }

  wrapText(ctx, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = ctx.measureText(testLine);

      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines;
  }

  generateOne(jokeIndex = null) {
    const joke = jokeIndex !== null
      ? this.jokes[jokeIndex]
      : this.selectRandom(this.jokes);

    const category = joke.category;
    const bgColors = this.backgrounds[category] || this.backgrounds.neutral;
    const bgColor = this.selectRandom(bgColors);
    const character = this.characters[joke.character] || this.characters.terminal;
    const border = this.selectRandom(this.borders);
    const fontStyle = this.selectRandom(this.fonts);

    // Create canvas
    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, this.width, this.height);

    // Add gradient overlay
    const gradient = ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);

    // Border effect
    if (border === 'solid') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 20;
      ctx.strokeRect(30, 30, this.width - 60, this.height - 60);
    } else if (border === 'binary') {
      ctx.fillStyle = 'rgba(0,255,0,0.1)';
      ctx.font = '14px monospace';
      for (let y = 0; y < this.height; y += 20) {
        let binaryLine = '';
        for (let x = 0; x < 100; x++) {
          binaryLine += Math.random() > 0.5 ? '1' : '0';
        }
        ctx.fillText(binaryLine, 10, y);
      }
    }

    // Character symbol (large, in background)
    ctx.font = '300px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.textAlign = 'center';
    ctx.fillText(character.emoji, this.width / 2, 400);

    // Category label
    ctx.font = 'bold 32px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.textAlign = 'left';
    ctx.fillText(category.toUpperCase() + ' JOKE', 60, 80);

    // Setup text
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';

    const setupFont = fontStyle === 'monospace'
      ? '42px monospace'
      : fontStyle === 'italic'
        ? 'italic 42px sans-serif'
        : 'bold 42px sans-serif';

    ctx.font = setupFont;
    const setupLines = this.wrapText(ctx, joke.setup, this.width - 120);

    let y = 500;
    for (const line of setupLines) {
      ctx.fillText(line, this.width / 2, y);
      y += 55;
    }

    // Punchline
    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 48px sans-serif';
    const punchlineLines = this.wrapText(ctx, joke.punchline, this.width - 120);

    y += 60;
    for (const line of punchlineLines) {
      ctx.fillText(line, this.width / 2, y);
      y += 60;
    }

    // Joke ID badge
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(this.width - 140, this.height - 80, 100, 50, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`#${joke.id}`, this.width - 90, this.height - 48);

    // Collection branding
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('OS WARS: DEV JOKES', 60, this.height - 50);

    const traits = [
      { trait_type: 'Category', value: joke.category },
      { trait_type: 'Character', value: character.label },
      { trait_type: 'Background', value: bgColor },
      { trait_type: 'Border', value: border },
      { trait_type: 'Font Style', value: fontStyle },
      { trait_type: 'Joke ID', value: joke.id.toString() },
    ];

    return {
      jokeId: joke.id,
      setup: joke.setup,
      punchline: joke.punchline,
      traits,
      image: canvas.toBuffer('image/png'),
    };
  }

  async generateCollection(config) {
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

    for (let i = 0; i < size; i++) {
      // Try to use unique jokes first
      let jokeIndex = null;
      if (usedJokes.size < this.jokes.length) {
        do {
          jokeIndex = Math.floor(Math.random() * this.jokes.length);
        } while (usedJokes.has(jokeIndex));
        usedJokes.add(jokeIndex);
      }

      const result = this.generateOne(jokeIndex);
      const tokenId = i;

      // Save image
      await fs.writeFile(
        path.join(imagesDir, `${tokenId}.png`),
        result.image
      );

      // Create metadata
      const metadata = {
        name: `OS Wars Joke #${tokenId}`,
        description: `${result.setup}\n\n${result.punchline}`,
        image: '', // Updated after IPFS upload
        attributes: result.traits,
        properties: {
          setup: result.setup,
          punchline: result.punchline,
          jokeId: result.jokeId,
        },
        seller_fee_basis_points: royaltyBps,
        fee_recipient: royaltyAddress,
      };

      await fs.writeFile(
        path.join(metadataDir, `${tokenId}.json`),
        JSON.stringify(metadata, null, 2)
      );

      results.push({
        tokenId,
        jokeId: result.jokeId,
        traits: result.traits,
      });

      if ((i + 1) % 10 === 0 || i === size - 1) {
        console.log(`Generated ${i + 1}/${size} joke NFTs`);
      }
    }

    return {
      size: results.length,
      imagesDir,
      metadataDir,
      results,
    };
  }
}

export default new JokeGenerator();
