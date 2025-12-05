import { create } from 'kubo-rpc-client';
import fs from 'fs/promises';
import path from 'path';

class IPFSService {
  constructor() {
    this.client = null;
    this.gateway = process.env.IPFS_GATEWAY || 'https://ipfs.io/ipfs';
  }

  async connect() {
    if (this.client) return this.client;

    const host = process.env.IPFS_HOST || 'localhost';
    const port = process.env.IPFS_PORT || 5001;
    const protocol = process.env.IPFS_PROTOCOL || 'http';

    try {
      this.client = create({
        host,
        port,
        protocol,
      });

      // Test connection
      const version = await this.client.version();
      console.log(`Connected to IPFS node v${version.version}`);
      return this.client;
    } catch (error) {
      console.error('Failed to connect to IPFS:', error.message);
      throw error;
    }
  }

  async uploadFile(filePath) {
    await this.connect();

    const content = await fs.readFile(filePath);
    const result = await this.client.add(content, {
      pin: true,
    });

    return {
      cid: result.cid.toString(),
      url: `${this.gateway}/${result.cid.toString()}`,
      size: result.size,
    };
  }

  async uploadBuffer(buffer, filename) {
    await this.connect();

    const result = await this.client.add({
      path: filename,
      content: buffer,
    }, {
      pin: true,
    });

    return {
      cid: result.cid.toString(),
      url: `${this.gateway}/${result.cid.toString()}`,
      size: result.size,
    };
  }

  async uploadJSON(data) {
    await this.connect();

    const content = JSON.stringify(data, null, 2);
    const result = await this.client.add(content, {
      pin: true,
    });

    return {
      cid: result.cid.toString(),
      url: `${this.gateway}/${result.cid.toString()}`,
      size: result.size,
    };
  }

  async uploadDirectory(dirPath) {
    await this.connect();

    const files = [];
    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isFile()) {
        const filePath = path.join(dirPath, entry.name);
        const content = await fs.readFile(filePath);
        files.push({
          path: entry.name,
          content,
        });
      }
    }

    const results = [];
    for await (const result of this.client.addAll(files, {
      pin: true,
      wrapWithDirectory: true,
    })) {
      results.push(result);
    }

    // Last result is the directory
    const dirResult = results[results.length - 1];
    return {
      cid: dirResult.cid.toString(),
      url: `${this.gateway}/${dirResult.cid.toString()}`,
      files: results.slice(0, -1).map(r => ({
        path: r.path,
        cid: r.cid.toString(),
      })),
    };
  }

  async uploadCollection(imagesDir, metadataDir) {
    console.log('Uploading images to IPFS...');
    const imagesResult = await this.uploadDirectory(imagesDir);
    console.log(`Images uploaded: ${imagesResult.cid}`);

    // Update metadata with IPFS image URLs
    const metadataFiles = await fs.readdir(metadataDir);
    for (const file of metadataFiles) {
      if (file.endsWith('.json')) {
        const metadataPath = path.join(metadataDir, file);
        const metadata = JSON.parse(await fs.readFile(metadataPath, 'utf-8'));

        // Update image URL to point to IPFS
        const tokenId = path.basename(file, '.json');
        metadata.image = `ipfs://${imagesResult.cid}/${tokenId}.png`;

        await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));
      }
    }

    console.log('Uploading metadata to IPFS...');
    const metadataResult = await this.uploadDirectory(metadataDir);
    console.log(`Metadata uploaded: ${metadataResult.cid}`);

    return {
      images: imagesResult,
      metadata: metadataResult,
      baseURI: `ipfs://${metadataResult.cid}/`,
    };
  }

  getIPFSUrl(cid) {
    return `ipfs://${cid}`;
  }

  getGatewayUrl(cid) {
    return `${this.gateway}/${cid}`;
  }
}

export default new IPFSService();
