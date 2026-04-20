import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import ipfs from '../services/ipfs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const collectionsDir = path.join(__dirname, '../../collections');

// Check IPFS connection
router.get('/status', async (req, res) => {
  try {
    const client = await ipfs.connect();
    const version = await client.version();
    const id = await client.id();

    res.json({
      connected: true,
      version: version.version,
      peerId: id.id,
      gateway: ipfs.gateway,
    });
  } catch (error) {
    res.status(500).json({
      connected: false,
      error: error.message,
    });
  }
});

// Upload collection to IPFS
router.post('/upload/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    const configPath = path.join(collectionPath, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    const imagesDir = path.join(collectionPath, 'output', 'images');
    const metadataDir = path.join(collectionPath, 'output', 'metadata');

    // Update status
    config.status = 'uploading';
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    const result = await ipfs.uploadCollection(imagesDir, metadataDir);

    // Update config with IPFS info
    config.status = 'uploaded';
    config.ipfs = {
      imagesCID: result.images.cid,
      metadataCID: result.metadata.cid,
      baseURI: result.baseURI,
      gatewayBaseURI: result.gatewayBaseURI,
      uploadedAt: new Date().toISOString(),
    };
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    res.json({
      message: 'Collection uploaded to IPFS',
      imagesCID: result.images.cid,
      metadataCID: result.metadata.cid,
      baseURI: result.baseURI,
      gatewayBaseURI: result.gatewayBaseURI,
      previewUrl: `${result.gatewayBaseURI}0.json`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload single file
router.post('/upload-file', async (req, res) => {
  try {
    const { content, filename } = req.body;
    const buffer = Buffer.from(content, 'base64');
    const result = await ipfs.uploadBuffer(buffer, filename);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload JSON
router.post('/upload-json', async (req, res) => {
  try {
    const result = await ipfs.uploadJSON(req.body.data);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get gateway URL for CID
router.get('/gateway/:cid', (req, res) => {
  res.json({
    ipfsUrl: ipfs.getIPFSUrl(req.params.cid),
    gatewayUrl: ipfs.getGatewayUrl(req.params.cid),
  });
});

export default router;
