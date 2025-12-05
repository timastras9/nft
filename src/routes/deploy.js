import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { ethers } from 'ethers';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const collectionsDir = path.join(__dirname, '../../collections');

// Get deployment status
router.get('/status/:slug', async (req, res) => {
  try {
    const configPath = path.join(collectionsDir, req.params.slug, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    res.json({
      status: config.status,
      contract: config.contract || null,
      ipfs: config.ipfs || null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Estimate deployment gas
router.get('/estimate/:slug', async (req, res) => {
  try {
    const provider = new ethers.JsonRpcProvider(process.env.ETHEREUM_RPC_URL);
    const gasPrice = await provider.getFeeData();

    // Approximate gas for NFT contract deployment
    const estimatedGas = 2500000n;

    res.json({
      estimatedGas: estimatedGas.toString(),
      gasPrice: gasPrice.gasPrice?.toString(),
      maxFeePerGas: gasPrice.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: gasPrice.maxPriorityFeePerGas?.toString(),
      estimatedCostWei: (estimatedGas * (gasPrice.maxFeePerGas || gasPrice.gasPrice || 0n)).toString(),
      estimatedCostEth: ethers.formatEther(estimatedGas * (gasPrice.maxFeePerGas || gasPrice.gasPrice || 0n)),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Deploy contract (this triggers hardhat deployment)
router.post('/deploy/:slug', async (req, res) => {
  try {
    const collectionPath = path.join(collectionsDir, req.params.slug);
    const configPath = path.join(collectionPath, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    if (!config.ipfs?.baseURI) {
      return res.status(400).json({ error: 'Collection must be uploaded to IPFS first' });
    }

    // Update status
    config.status = 'deploying';
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    // The actual deployment happens via hardhat script
    // This endpoint prepares the deployment config
    const deployConfig = {
      name: config.name,
      symbol: req.body.symbol || config.name.toUpperCase().replace(/\s+/g, '').slice(0, 5),
      baseURI: config.ipfs.baseURI,
      maxSupply: config.size || config.generatedSize,
      royaltyBps: config.royaltyBps || 500,
      royaltyAddress: config.royaltyAddress || req.body.royaltyAddress,
      mintPrice: req.body.mintPrice || '0.01',
    };

    // Save deployment config
    await fs.writeFile(
      path.join(collectionPath, 'deploy-config.json'),
      JSON.stringify(deployConfig, null, 2)
    );

    res.json({
      message: 'Deployment config prepared. Run: npm run deploy',
      config: deployConfig,
      command: `COLLECTION=${req.params.slug} npm run deploy`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Record deployment result
router.post('/deployed/:slug', async (req, res) => {
  try {
    const configPath = path.join(collectionsDir, req.params.slug, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    config.status = 'deployed';
    config.contract = {
      address: req.body.address,
      network: req.body.network,
      txHash: req.body.txHash,
      deployedAt: new Date().toISOString(),
      etherscanUrl: `https://etherscan.io/address/${req.body.address}`,
      openseaUrl: `https://opensea.io/collection/${req.params.slug}`,
    };

    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    res.json({
      message: 'Deployment recorded',
      contract: config.contract,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
