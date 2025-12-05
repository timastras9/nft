import hre from 'hardhat';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const collectionSlug = process.env.COLLECTION;
  if (!collectionSlug) {
    console.error('Please set COLLECTION env var');
    process.exit(1);
  }

  const configPath = path.join(__dirname, '../../collections', collectionSlug, 'deploy-config.json');
  const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

  console.log('Deploying NFT Collection...');
  console.log('Config:', config);

  const [deployer] = await hre.ethers.getSigners();
  console.log('Deploying with account:', deployer.address);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log('Account balance:', hre.ethers.formatEther(balance), 'ETH');

  const NFTCollection = await hre.ethers.getContractFactory('NFTCollection');

  const mintPriceWei = hre.ethers.parseEther(config.mintPrice || '0.01');

  const contract = await NFTCollection.deploy(
    config.name,
    config.symbol,
    config.baseURI,
    config.maxSupply,
    mintPriceWei,
    config.royaltyAddress || deployer.address,
    config.royaltyBps || 500
  );

  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log('NFT Collection deployed to:', address);

  // Save deployment info
  const deploymentInfo = {
    address,
    network: hre.network.name,
    deployer: deployer.address,
    txHash: contract.deploymentTransaction()?.hash,
    deployedAt: new Date().toISOString(),
    config,
  };

  const deploymentPath = path.join(__dirname, '../../collections', collectionSlug, 'deployment.json');
  await fs.writeFile(deploymentPath, JSON.stringify(deploymentInfo, null, 2));

  console.log('Deployment info saved to:', deploymentPath);

  // Verify on Etherscan (if not local)
  if (hre.network.name !== 'hardhat' && hre.network.name !== 'localhost') {
    console.log('Waiting for block confirmations...');
    await contract.deploymentTransaction()?.wait(5);

    console.log('Verifying contract on Etherscan...');
    try {
      await hre.run('verify:verify', {
        address,
        constructorArguments: [
          config.name,
          config.symbol,
          config.baseURI,
          config.maxSupply,
          mintPriceWei,
          config.royaltyAddress || deployer.address,
          config.royaltyBps || 500,
        ],
      });
      console.log('Contract verified on Etherscan');
    } catch (error) {
      console.log('Verification failed:', error.message);
    }
  }

  console.log('\n=== Deployment Complete ===');
  console.log(`Contract: ${address}`);
  console.log(`OpenSea: https://opensea.io/collection/${collectionSlug}`);
  console.log(`Etherscan: https://etherscan.io/address/${address}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
