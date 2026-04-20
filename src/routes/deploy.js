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

    // Support both IPFS and R2 storage
    const baseURI = config.ipfs?.baseURI || config.storage?.baseURI;
    if (!baseURI) {
      return res.status(400).json({ error: 'Collection must be uploaded first (IPFS or R2)' });
    }

    // Update status
    config.status = 'deploying';
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));

    // The actual deployment happens via hardhat script
    // This endpoint prepares the deployment config
    const deployConfig = {
      name: config.name,
      symbol: req.body.symbol || config.name.toUpperCase().replace(/\s+/g, '').slice(0, 5),
      baseURI: baseURI,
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

// Contract ABI for mint functions
const NFT_ABI = [
  "function mintingEnabled() view returns (bool)",
  "function toggleMinting()",
  "function ownerMint(address to, uint256 quantity)",
  "function mint(uint256 quantity) payable",
  "function totalMinted() view returns (uint256)",
  "function maxSupply() view returns (uint256)",
  "function mintPrice() view returns (uint256)",
  "function owner() view returns (address)",
  "function balanceOf(address owner) view returns (uint256)",
  "function tokenURI(uint256 tokenId) view returns (string)"
];

// Get contract instance
function getContract(address) {
  const provider = new ethers.JsonRpcProvider(process.env.ETHEREUM_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  return new ethers.Contract(address, NFT_ABI, wallet);
}

// Get contract info
router.get('/contract/:slug', async (req, res) => {
  try {
    const configPath = path.join(collectionsDir, req.params.slug, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    if (!config.contract?.address) {
      return res.status(400).json({ error: 'Contract not deployed yet' });
    }

    const contract = getContract(config.contract.address);

    const [mintingEnabled, totalMinted, maxSupply, mintPrice, owner] = await Promise.all([
      contract.mintingEnabled(),
      contract.totalMinted(),
      contract.maxSupply(),
      contract.mintPrice(),
      contract.owner()
    ]);

    res.json({
      address: config.contract.address,
      mintingEnabled,
      totalMinted: totalMinted.toString(),
      maxSupply: maxSupply.toString(),
      mintPrice: ethers.formatEther(mintPrice),
      owner,
      etherscanUrl: config.contract.etherscanUrl,
      openseaUrl: config.contract.openseaUrl
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Toggle minting
router.post('/toggle-minting/:slug', async (req, res) => {
  try {
    const configPath = path.join(collectionsDir, req.params.slug, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    if (!config.contract?.address) {
      return res.status(400).json({ error: 'Contract not deployed yet' });
    }

    const contract = getContract(config.contract.address);

    console.log('Toggling minting...');
    const tx = await contract.toggleMinting();
    console.log('Transaction sent:', tx.hash);

    const receipt = await tx.wait();
    console.log('Transaction confirmed:', receipt.hash);

    const mintingEnabled = await contract.mintingEnabled();

    res.json({
      message: `Minting ${mintingEnabled ? 'enabled' : 'disabled'}`,
      mintingEnabled,
      txHash: receipt.hash,
      etherscanUrl: `https://etherscan.io/tx/${receipt.hash}`
    });
  } catch (error) {
    console.error('Toggle minting error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Owner mint (free mint for owner)
router.post('/owner-mint/:slug', async (req, res) => {
  try {
    const configPath = path.join(collectionsDir, req.params.slug, 'config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    if (!config.contract?.address) {
      return res.status(400).json({ error: 'Contract not deployed yet' });
    }

    const quantity = parseInt(req.body.quantity) || 1;
    const to = req.body.to || process.env.OWNER_ADDRESS;

    if (!to) {
      // Get owner from contract
      const contract = getContract(config.contract.address);
      const owner = await contract.owner();
      req.body.to = owner;
    }

    const contract = getContract(config.contract.address);

    console.log(`Owner minting ${quantity} NFTs to ${req.body.to || 'owner'}...`);
    const tx = await contract.ownerMint(req.body.to || await contract.owner(), quantity);
    console.log('Transaction sent:', tx.hash);

    const receipt = await tx.wait();
    console.log('Transaction confirmed:', receipt.hash);

    const totalMinted = await contract.totalMinted();

    res.json({
      message: `Minted ${quantity} NFTs`,
      quantity,
      to: req.body.to,
      totalMinted: totalMinted.toString(),
      txHash: receipt.hash,
      etherscanUrl: `https://etherscan.io/tx/${receipt.hash}`
    });
  } catch (error) {
    console.error('Owner mint error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
