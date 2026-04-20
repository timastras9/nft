import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import collectionRoutes from './routes/collection.js';
import generatorRoutes from './routes/generator.js';
import ipfsRoutes from './routes/ipfs.js';
import r2Routes from './routes/r2.js';
import deployRoutes from './routes/deploy.js';
import jokesRoutes from './routes/jokes.js';
import grokRoutes from './routes/grok.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));

// Routes
app.use('/api/collection', collectionRoutes);
app.use('/api/generator', generatorRoutes);
app.use('/api/ipfs', ipfsRoutes);
app.use('/api/r2', r2Routes);
app.use('/api/deploy', deployRoutes);
app.use('/api/jokes', jokesRoutes);
app.use('/api/grok', grokRoutes);

// Main dashboard
app.get('/', (req, res) => {
  res.render('dashboard');
});

// Collection manager
app.get('/collections', (req, res) => {
  res.render('collections');
});

// Layer editor
app.get('/layers', (req, res) => {
  res.render('layers');
});

// Generator preview
app.get('/generate', (req, res) => {
  res.render('generate');
});

// Deploy page
app.get('/deploy', (req, res) => {
  res.render('deploy');
});

// Unified collection manager (all-in-one)
app.get('/collection', (req, res) => {
  res.render('collection');
});

app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║                   NFT Generator Server                     ║
║                                                            ║
║   Dashboard:    http://localhost:${PORT}                     ║
║   API Docs:     http://localhost:${PORT}/api                 ║
║                                                            ║
║   Ready to create NFT collections!                         ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

export default app;
