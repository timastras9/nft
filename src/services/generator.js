import { createCanvas, loadImage } from '@napi-rs/canvas';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

class GeneratorService {
  constructor() {
    this.width = 1000;
    this.height = 1000;
    this.layers = [];
    this.generated = new Set();
  }

  async loadLayers(layersDir) {
    this.layers = [];
    const layerFolders = await fs.readdir(layersDir, { withFileTypes: true });

    // Sort folders by numeric prefix (e.g., "01_background", "02_body")
    const sortedFolders = layerFolders
      .filter(d => d.isDirectory())
      .sort((a, b) => {
        const numA = parseInt(a.name.split('_')[0]) || 0;
        const numB = parseInt(b.name.split('_')[0]) || 0;
        return numA - numB;
      });

    for (const folder of sortedFolders) {
      const layerPath = path.join(layersDir, folder.name);
      const traits = await fs.readdir(layerPath);

      const traitData = [];
      for (const trait of traits) {
        if (trait.match(/\.(png|jpg|jpeg|gif)$/i)) {
          // Parse rarity from filename: "trait_name#50.png" = 50% weight
          const match = trait.match(/^(.+?)(?:#(\d+))?\.(\w+)$/);
          const name = match ? match[1].replace(/_/g, ' ') : trait;
          const weight = match && match[2] ? parseInt(match[2]) : 100;

          traitData.push({
            name,
            file: trait,
            path: path.join(layerPath, trait),
            weight,
          });
        }
      }

      if (traitData.length > 0) {
        // Extract layer name without numeric prefix
        const layerName = folder.name.replace(/^\d+_/, '').replace(/_/g, ' ');

        this.layers.push({
          name: layerName,
          folder: folder.name,
          traits: traitData,
        });
      }
    }

    return this.layers;
  }

  selectTrait(layer) {
    const totalWeight = layer.traits.reduce((sum, t) => sum + t.weight, 0);
    let random = Math.random() * totalWeight;

    for (const trait of layer.traits) {
      random -= trait.weight;
      if (random <= 0) {
        return trait;
      }
    }

    return layer.traits[layer.traits.length - 1];
  }

  generateDNA(selectedTraits) {
    const dnaString = selectedTraits.map(t => `${t.layer}:${t.trait}`).join('-');
    return crypto.createHash('sha256').update(dnaString).digest('hex').slice(0, 16);
  }

  async generateOne(layersDir) {
    if (this.layers.length === 0) {
      await this.loadLayers(layersDir);
    }

    const selectedTraits = [];
    for (const layer of this.layers) {
      const trait = this.selectTrait(layer);
      selectedTraits.push({
        layer: layer.name,
        trait: trait.name,
        path: trait.path,
      });
    }

    const dna = this.generateDNA(selectedTraits);

    // Check uniqueness
    if (this.generated.has(dna)) {
      return this.generateOne(layersDir); // Retry
    }

    this.generated.add(dna);

    // Create image
    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d');

    for (const trait of selectedTraits) {
      const image = await loadImage(trait.path);
      ctx.drawImage(image, 0, 0, this.width, this.height);
    }

    return {
      dna,
      traits: selectedTraits,
      image: canvas.toBuffer('image/png'),
    };
  }

  async generateCollection(config) {
    const {
      layersDir,
      outputDir,
      size,
      name,
      description,
      externalUrl,
      royaltyBps = 500,
      royaltyAddress,
    } = config;

    const imagesDir = path.join(outputDir, 'images');
    const metadataDir = path.join(outputDir, 'metadata');

    await fs.mkdir(imagesDir, { recursive: true });
    await fs.mkdir(metadataDir, { recursive: true });

    this.generated.clear();
    await this.loadLayers(layersDir);

    const results = [];

    for (let i = 0; i < size; i++) {
      const tokenId = i;
      const result = await this.generateOne(layersDir);

      // Save image
      const imagePath = path.join(imagesDir, `${tokenId}.png`);
      await fs.writeFile(imagePath, result.image);

      // Create OpenSea-compatible metadata
      const metadata = {
        name: `${name} #${tokenId}`,
        description,
        image: '', // Will be updated after IPFS upload
        external_url: externalUrl ? `${externalUrl}/${tokenId}` : undefined,
        attributes: result.traits.map(t => ({
          trait_type: t.layer,
          value: t.trait,
        })),
        // OpenSea royalty info
        seller_fee_basis_points: royaltyBps,
        fee_recipient: royaltyAddress,
      };

      const metadataPath = path.join(metadataDir, `${tokenId}.json`);
      await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));

      results.push({
        tokenId,
        dna: result.dna,
        traits: result.traits,
        imagePath,
        metadataPath,
      });

      // Progress logging
      if ((i + 1) % 100 === 0 || i === size - 1) {
        console.log(`Generated ${i + 1}/${size} NFTs`);
      }
    }

    // Create collection metadata (contract-level)
    const collectionMetadata = {
      name,
      description,
      image: '', // Collection image - update after IPFS upload
      external_link: externalUrl,
      seller_fee_basis_points: royaltyBps,
      fee_recipient: royaltyAddress,
    };

    await fs.writeFile(
      path.join(metadataDir, 'collection.json'),
      JSON.stringify(collectionMetadata, null, 2)
    );

    return {
      size: results.length,
      imagesDir,
      metadataDir,
      results,
    };
  }

  async previewRandom(layersDir) {
    this.generated.clear();
    await this.loadLayers(layersDir);
    return this.generateOne(layersDir);
  }

  getRarityReport() {
    // Calculate rarity based on generated collection
    const report = {};

    for (const layer of this.layers) {
      report[layer.name] = {};
      const totalWeight = layer.traits.reduce((sum, t) => sum + t.weight, 0);

      for (const trait of layer.traits) {
        report[layer.name][trait.name] = {
          weight: trait.weight,
          probability: ((trait.weight / totalWeight) * 100).toFixed(2) + '%',
        };
      }
    }

    return report;
  }
}

export default new GeneratorService();
