import { parentPort, workerData } from 'worker_threads';
import { createCanvas } from '@napi-rs/canvas';
import GIFEncoder from 'gif-encoder-2';

// Worker receives joke data and generates a single GIF
const { joke, palette, width, height } = workerData;

function selectRandom(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function wrapText(ctx, text, maxWidth) {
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

function drawGlowText(ctx, text, x, y, color, glowColor, blur = 20) {
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = blur;
  ctx.fillStyle = glowColor;
  ctx.fillText(text, x, y);

  ctx.shadowBlur = blur / 2;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);

  ctx.shadowBlur = 0;
}

function drawScanlines(ctx, width, height, opacity = 0.1) {
  ctx.fillStyle = `rgba(0, 0, 0, ${opacity})`;
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 2);
  }
}

function drawGridBackground(ctx, width, height, color, offset = 0) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;

  for (let x = offset % 40; x < width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let y = offset % 40; y < height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function drawFrame(ctx, joke, palette, frameNum, totalFrames, showPunchline, punchlineProgress, width, height) {
  const { bg, accent, glow } = palette;

  const bgGradient = ctx.createLinearGradient(0, 0, width, height);
  const shift = (frameNum / totalFrames) * 0.3;
  bgGradient.addColorStop(0, bg[0]);
  bgGradient.addColorStop(0.5 + shift, bg[1]);
  bgGradient.addColorStop(1, bg[2]);
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, width, height);

  const gridOffset = frameNum * 2;
  drawGridBackground(ctx, width, height, `rgba(${joke.category === 'linux' ? '0, 255, 65' : '0, 212, 255'}, 0.1)`, gridOffset);

  const cornerSize = 60;
  ctx.strokeStyle = accent[0];
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.moveTo(0, cornerSize);
  ctx.lineTo(0, 0);
  ctx.lineTo(cornerSize, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(width - cornerSize, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, cornerSize);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, height - cornerSize);
  ctx.lineTo(0, height);
  ctx.lineTo(cornerSize, height);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(width - cornerSize, height);
  ctx.lineTo(width, height);
  ctx.lineTo(width, height - cornerSize);
  ctx.stroke();

  const badgeText = joke.category === 'linux' ? '[ LINUX ]' : '[ WINDOWS ]';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  drawGlowText(ctx, badgeText, width / 2, 50, '#ffffff', glow, 15);

  const lineY = 80;
  const lineWidth = 200 + Math.sin(frameNum * 0.3) * 50;
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2;
  ctx.shadowColor = glow;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(width / 2 - lineWidth / 2, lineY);
  ctx.lineTo(width / 2 + lineWidth / 2, lineY);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.font = 'bold 32px monospace';
  ctx.textAlign = 'center';
  const setupLines = wrapText(ctx, joke.setup, width - 80);

  let y = 200;
  for (const line of setupLines) {
    drawGlowText(ctx, line, width / 2, y, '#ffffff', glow, 10);
    y += 45;
  }

  if (!showPunchline) {
    const dots = '.'.repeat((Math.floor(frameNum / 3) % 4));
    ctx.font = 'bold 48px monospace';
    drawGlowText(ctx, dots, width / 2, y + 80, accent[0], glow, 15);
  } else {
    y += 60;

    const boxPadding = 20;
    ctx.font = 'bold 36px monospace';
    const punchlineLines = wrapText(ctx, joke.punchline, width - 100);
    const boxHeight = punchlineLines.length * 50 + boxPadding * 2;

    ctx.fillStyle = `rgba(0, 0, 0, ${0.7 * punchlineProgress})`;
    ctx.strokeStyle = accent[0];
    ctx.lineWidth = 2;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 20 * punchlineProgress;

    const boxY = y - 20;
    ctx.fillRect(40, boxY, width - 80, boxHeight);
    ctx.strokeRect(40, boxY, width - 80, boxHeight);
    ctx.shadowBlur = 0;

    y += 25;
    for (const line of punchlineLines) {
      const alpha = punchlineProgress;
      ctx.fillStyle = `rgba(255, 215, 0, ${alpha})`;
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 20 * alpha;
      ctx.fillText(line, width / 2, y);
      ctx.shadowBlur = 0;
      y += 50;
    }
  }

  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'right';
  drawGlowText(ctx, `#${String(joke.id).padStart(4, '0')}`, width - 30, height - 30, '#ffffff', glow, 8);

  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'left';
  drawGlowText(ctx, 'OS WARS', 30, height - 30, accent[0], glow, 8);

  drawScanlines(ctx, width, height, 0.05);
}

// Generate the GIF
const canvas = createCanvas(width, height);
const ctx = canvas.getContext('2d');

const encoder = new GIFEncoder(width, height, 'neuquant', true);
encoder.setDelay(80);
encoder.setQuality(10);
encoder.setRepeat(0);
encoder.start();

const setupFrames = 20;
const revealFrames = 8;
const holdFrames = 25;
const totalFrames = setupFrames + revealFrames + holdFrames;

for (let i = 0; i < setupFrames; i++) {
  drawFrame(ctx, joke, palette, i, totalFrames, false, 0, width, height);
  encoder.addFrame(ctx.getImageData(0, 0, width, height).data);
}

for (let i = 0; i < revealFrames; i++) {
  const progress = (i + 1) / revealFrames;
  drawFrame(ctx, joke, palette, setupFrames + i, totalFrames, true, progress, width, height);
  encoder.addFrame(ctx.getImageData(0, 0, width, height).data);
}

for (let i = 0; i < holdFrames; i++) {
  drawFrame(ctx, joke, palette, setupFrames + revealFrames + i, totalFrames, true, 1, width, height);
  encoder.addFrame(ctx.getImageData(0, 0, width, height).data);
}

encoder.finish();

// Send back the GIF buffer
parentPort.postMessage({
  jokeId: joke.id,
  gif: encoder.out.getData(),
});
