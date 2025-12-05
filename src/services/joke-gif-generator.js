import { createCanvas } from '@napi-rs/canvas';
import GIFEncoder from 'gif-encoder-2';
import fs from 'fs/promises';
import path from 'path';

class JokeGifGenerator {
  constructor() {
    this.width = 1200;
    this.height = 1200;
    this.jokes = [];

    this.backgrounds = {
      microsoft: ['#0078D4', '#00BCF2', '#FFB900', '#E81123'],
      linux: ['#1793D1', '#FCC624', '#DD4814', '#333333'],
      neutral: ['#2D2D2D', '#1E1E1E', '#252526', '#3C3C3C'],
    };

    this.characters = {
      windows: { symbol: 'W', label: 'Windows' },
      linux: { symbol: 'L', label: 'Linux' },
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

  drawFrame(ctx, joke, bgColor, character, border, fontStyle, showPunchline, punchlineOpacity = 1) {
    // Clear and draw background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, this.width, this.height);

    // Gradient overlay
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
    ctx.fillText(character.symbol, this.width / 2, 400);

    // Category label
    ctx.font = 'bold 32px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.textAlign = 'left';
    ctx.fillText(joke.category.toUpperCase() + ' JOKE', 60, 80);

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

    let y = 480;
    for (const line of setupLines) {
      ctx.fillText(line, this.width / 2, y);
      y += 55;
    }

    // Punchline (with fade-in effect)
    if (showPunchline) {
      ctx.fillStyle = `rgba(255, 215, 0, ${punchlineOpacity})`;
      ctx.font = 'bold 52px sans-serif';
      const punchlineLines = this.wrapText(ctx, joke.punchline, this.width - 120);

      y += 80;
      for (const line of punchlineLines) {
        ctx.fillText(line, this.width / 2, y);
        y += 65;
      }
    } else {
      // Show "..." while waiting
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.font = 'bold 60px sans-serif';
      ctx.fillText('...', this.width / 2, y + 100);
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
  }

  async generateGif(jokeIndex = null) {
    const joke = jokeIndex !== null
      ? this.jokes[jokeIndex]
      : this.selectRandom(this.jokes);

    const category = joke.category;
    const bgColors = this.backgrounds[category] || this.backgrounds.neutral;
    const bgColor = this.selectRandom(bgColors);
    const character = this.characters[joke.character] || this.characters.linux;
    const border = this.selectRandom(this.borders);
    const fontStyle = this.selectRandom(this.fonts);

    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d');

    // Create GIF encoder
    const encoder = new GIFEncoder(this.width, this.height, 'neuquant', true);
    encoder.setDelay(100); // 100ms per frame default
    encoder.setQuality(10);
    encoder.start();

    // Frame 1-10: Show setup with "..." (1 second)
    for (let i = 0; i < 10; i++) {
      this.drawFrame(ctx, joke, bgColor, character, border, fontStyle, false);
      encoder.setDelay(100);
      encoder.addFrame(ctx);
    }

    // Frame 11-15: Fade in punchline (0.5 seconds)
    for (let i = 0; i < 5; i++) {
      const opacity = (i + 1) / 5;
      this.drawFrame(ctx, joke, bgColor, character, border, fontStyle, true, opacity);
      encoder.setDelay(100);
      encoder.addFrame(ctx);
    }

    // Frame 16-45: Hold punchline (3 seconds - the pause!)
    this.drawFrame(ctx, joke, bgColor, character, border, fontStyle, true, 1);
    encoder.setDelay(3000);
    encoder.addFrame(ctx);

    encoder.finish();

    const traits = [
      { trait_type: 'Category', value: joke.category },
      { trait_type: 'Character', value: character.label },
      { trait_type: 'Background', value: bgColor },
      { trait_type: 'Border', value: border },
      { trait_type: 'Font Style', value: fontStyle },
      { trait_type: 'Joke ID', value: joke.id.toString() },
      { trait_type: 'Format', value: 'Animated GIF' },
    ];

    return {
      jokeId: joke.id,
      setup: joke.setup,
      punchline: joke.punchline,
      traits,
      gif: encoder.out.getData(),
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
      let jokeIndex = null;
      if (usedJokes.size < this.jokes.length) {
        do {
          jokeIndex = Math.floor(Math.random() * this.jokes.length);
        } while (usedJokes.has(jokeIndex));
        usedJokes.add(jokeIndex);
      }

      const result = await this.generateGif(jokeIndex);
      const tokenId = i;

      // Save GIF
      await fs.writeFile(
        path.join(imagesDir, `${tokenId}.gif`),
        result.gif
      );

      // Create metadata
      const metadata = {
        name: `OS Wars Joke #${tokenId}`,
        description: `${result.setup}\n\n${result.punchline}`,
        image: '',
        animation_url: '', // For animated content on OpenSea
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
        console.log(`Generated ${i + 1}/${size} joke GIFs`);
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

export default new JokeGifGenerator();
