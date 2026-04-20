import { createCanvas } from '@napi-rs/canvas';
import GIFEncoder from 'gif-encoder-2';
import fs from 'fs/promises';
import path from 'path';

class JokeGifGenerator {
  constructor() {
    this.width = 800;
    this.height = 800;
    this.jokes = [];

    // Web3/Cyberpunk color palettes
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
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  drawGlowText(ctx, text, x, y, color, glowColor, blur = 20) {
    // Glow layers
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = blur;
    ctx.fillStyle = glowColor;
    ctx.fillText(text, x, y);

    ctx.shadowBlur = blur / 2;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);

    // Reset shadow
    ctx.shadowBlur = 0;
  }

  drawScanlines(ctx, opacity = 0.1) {
    ctx.fillStyle = `rgba(0, 0, 0, ${opacity})`;
    for (let y = 0; y < this.height; y += 4) {
      ctx.fillRect(0, y, this.width, 2);
    }
  }

  drawGridBackground(ctx, color, offset = 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;

    // Vertical lines
    for (let x = offset % 40; x < this.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }

    // Horizontal lines
    for (let y = offset % 40; y < this.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }
  }

  drawGlitchEffect(ctx, intensity = 5) {
    const imageData = ctx.getImageData(0, 0, this.width, this.height);
    const data = imageData.data;

    // Random horizontal shifts
    for (let i = 0; i < 3; i++) {
      const y = Math.floor(Math.random() * this.height);
      const h = Math.floor(Math.random() * 10) + 2;
      const shift = Math.floor(Math.random() * intensity * 2) - intensity;

      for (let row = y; row < Math.min(y + h, this.height); row++) {
        for (let x = 0; x < this.width; x++) {
          const srcX = Math.max(0, Math.min(this.width - 1, x + shift));
          const srcIdx = (row * this.width + srcX) * 4;
          const dstIdx = (row * this.width + x) * 4;

          // RGB shift
          data[dstIdx] = data[srcIdx + (Math.random() > 0.5 ? 0 : 4)];
          data[dstIdx + 1] = data[srcIdx + 1];
          data[dstIdx + 2] = data[srcIdx + (Math.random() > 0.5 ? 2 : -4)];
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  drawFrame(ctx, joke, palette, frameNum, totalFrames, showPunchline, punchlineProgress = 0) {
    const { bg, accent, glow } = palette;

    // Animated gradient background
    const bgGradient = ctx.createLinearGradient(0, 0, this.width, this.height);
    const shift = (frameNum / totalFrames) * 0.3;
    bgGradient.addColorStop(0, bg[0]);
    bgGradient.addColorStop(0.5 + shift, bg[1]);
    bgGradient.addColorStop(1, bg[2]);
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, this.width, this.height);

    // Animated grid
    const gridOffset = frameNum * 2;
    this.drawGridBackground(ctx, `rgba(${joke.category === 'linux' ? '0, 255, 65' : '0, 212, 255'}, 0.1)`, gridOffset);

    // Corner decorations - cyber style
    const cornerSize = 60;
    ctx.strokeStyle = accent[0];
    ctx.lineWidth = 3;

    // Top left
    ctx.beginPath();
    ctx.moveTo(0, cornerSize);
    ctx.lineTo(0, 0);
    ctx.lineTo(cornerSize, 0);
    ctx.stroke();

    // Top right
    ctx.beginPath();
    ctx.moveTo(this.width - cornerSize, 0);
    ctx.lineTo(this.width, 0);
    ctx.lineTo(this.width, cornerSize);
    ctx.stroke();

    // Bottom left
    ctx.beginPath();
    ctx.moveTo(0, this.height - cornerSize);
    ctx.lineTo(0, this.height);
    ctx.lineTo(cornerSize, this.height);
    ctx.stroke();

    // Bottom right
    ctx.beginPath();
    ctx.moveTo(this.width - cornerSize, this.height);
    ctx.lineTo(this.width, this.height);
    ctx.lineTo(this.width, this.height - cornerSize);
    ctx.stroke();

    // Category badge with glow
    const badgeText = joke.category === 'linux' ? '[ LINUX ]' : '[ WINDOWS ]';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    this.drawGlowText(ctx, badgeText, this.width / 2, 50, '#ffffff', glow, 15);

    // Animated decorative line
    const lineY = 80;
    const lineWidth = 200 + Math.sin(frameNum * 0.3) * 50;
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(this.width / 2 - lineWidth / 2, lineY);
    ctx.lineTo(this.width / 2 + lineWidth / 2, lineY);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Setup text with typewriter effect or full display
    ctx.font = 'bold 32px monospace';
    ctx.textAlign = 'center';
    const setupLines = this.wrapText(ctx, joke.setup, this.width - 80);

    let y = 200;
    for (const line of setupLines) {
      this.drawGlowText(ctx, line, this.width / 2, y, '#ffffff', glow, 10);
      y += 45;
    }

    // Waiting dots or punchline
    if (!showPunchline) {
      // Animated waiting indicator
      const dots = '.'.repeat((Math.floor(frameNum / 3) % 4));
      ctx.font = 'bold 48px monospace';
      this.drawGlowText(ctx, dots, this.width / 2, y + 80, accent[0], glow, 15);
    } else {
      // Punchline with dramatic reveal
      y += 60;

      // Punchline container box
      const boxPadding = 20;
      ctx.font = 'bold 36px monospace';
      const punchlineLines = this.wrapText(ctx, joke.punchline, this.width - 100);
      const boxHeight = punchlineLines.length * 50 + boxPadding * 2;

      // Glowing box
      ctx.fillStyle = `rgba(0, 0, 0, ${0.7 * punchlineProgress})`;
      ctx.strokeStyle = accent[0];
      ctx.lineWidth = 2;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 20 * punchlineProgress;

      const boxY = y - 20;
      ctx.fillRect(40, boxY, this.width - 80, boxHeight);
      ctx.strokeRect(40, boxY, this.width - 80, boxHeight);
      ctx.shadowBlur = 0;

      // Punchline text
      y += 25;
      for (const line of punchlineLines) {
        const alpha = punchlineProgress;
        ctx.fillStyle = `rgba(255, 215, 0, ${alpha})`;
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 20 * alpha;
        ctx.fillText(line, this.width / 2, y);
        ctx.shadowBlur = 0;
        y += 50;
      }
    }

    // Token ID badge
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'right';
    this.drawGlowText(ctx, `#${String(joke.id).padStart(4, '0')}`, this.width - 30, this.height - 30, '#ffffff', glow, 8);

    // Collection branding
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    this.drawGlowText(ctx, 'OS WARS', 30, this.height - 30, accent[0], glow, 8);

    // Scanlines overlay
    this.drawScanlines(ctx, 0.05);

    // Random glitch on some frames
    if (Math.random() > 0.85) {
      this.drawGlitchEffect(ctx, 10);
    }
  }

  async generateGif(jokeIndex = null) {
    const joke = jokeIndex !== null
      ? this.jokes[jokeIndex]
      : this.selectRandom(this.jokes);

    const palette = this.palettes[joke.category] || this.palettes.linux;

    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d');

    // Create GIF encoder with proper settings for playback
    const encoder = new GIFEncoder(this.width, this.height, 'neuquant', true);
    encoder.setDelay(80);
    encoder.setQuality(10);
    encoder.setRepeat(0); // 0 = loop forever
    encoder.start();

    const setupFrames = 20;      // ~1.6 seconds showing setup
    const revealFrames = 8;      // ~0.6 seconds fade in
    const holdFrames = 25;       // ~2 seconds hold on punchline
    const totalFrames = setupFrames + revealFrames + holdFrames;

    // Setup phase - animated waiting
    for (let i = 0; i < setupFrames; i++) {
      this.drawFrame(ctx, joke, palette, i, totalFrames, false, 0);
      encoder.addFrame(ctx.getImageData(0, 0, this.width, this.height).data);
    }

    // Reveal phase - punchline fades in
    for (let i = 0; i < revealFrames; i++) {
      const progress = (i + 1) / revealFrames;
      this.drawFrame(ctx, joke, palette, setupFrames + i, totalFrames, true, progress);
      encoder.addFrame(ctx.getImageData(0, 0, this.width, this.height).data);
    }

    // Hold phase - show complete punchline
    for (let i = 0; i < holdFrames; i++) {
      this.drawFrame(ctx, joke, palette, setupFrames + revealFrames + i, totalFrames, true, 1);
      encoder.addFrame(ctx.getImageData(0, 0, this.width, this.height).data);
    }

    encoder.finish();

    const traits = [
      { trait_type: 'Category', value: joke.category },
      { trait_type: 'Theme', value: joke.category === 'linux' ? 'Neon Green' : 'Cyber Blue' },
      { trait_type: 'Joke ID', value: joke.id.toString() },
      { trait_type: 'Format', value: 'Animated GIF' },
      { trait_type: 'Style', value: 'Cyberpunk' },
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
        animation_url: '',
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

      if ((i + 1) % 5 === 0 || i === size - 1) {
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
