import { create } from 'kubo-rpc-client';
import fs from 'fs/promises';
import path from 'path';

class IPFSService {
  constructor() {
    this.client = null;
    this.gateway = process.env.IPFS_GATEWAY || 'https://ipfs.io/ipfs';
    this.connected = false;
  }

  async connect() {
    if (this.client && this.connected) return this.client;

    const host = process.env.IPFS_HOST || 'localhost';
    const port = process.env.IPFS_PORT || 5001;
    const protocol = process.env.IPFS_PROTOCOL || 'http';

    // Build the URL - handle both direct and proxied API access
    const url = protocol === 'https'
      ? `https://${host}/api/v0`
      : `${protocol}://${host}:${port}`;

    try {
      this.client = create({ url });

      // Test connection
      const version = await this.client.version();
      console.log(`Connected to IPFS node v${version.version} at ${host}`);
      this.connected = true;
      return this.client;
    } catch (error) {
      console.error('Failed to connect to IPFS:', error.message);
      this.connected = false;
      throw error;
    }
  }

  isConnected() {
    return this.connected;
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

  async uploadCollection(imagesDir, metadataDir, imageExtension = 'png') {
    console.log('Uploading images to IPFS...');
    const imagesResult = await this.uploadDirectory(imagesDir);
    console.log(`Images uploaded: ${imagesResult.cid}`);

    // Determine file extension from first image if not specified
    const imageFiles = await fs.readdir(imagesDir);
    const firstImage = imageFiles.find(f => f.match(/\.(png|gif|jpg|jpeg|webp)$/i));
    const ext = firstImage ? path.extname(firstImage) : `.${imageExtension}`;

    // Update metadata with IPFS image URLs
    const metadataFiles = await fs.readdir(metadataDir);
    for (const file of metadataFiles) {
      if (file.endsWith('.json')) {
        const metadataPath = path.join(metadataDir, file);
        const metadata = JSON.parse(await fs.readFile(metadataPath, 'utf-8'));

        // Update image URL to point to IPFS
        const tokenId = path.basename(file, '.json');
        const imageUrl = `ipfs://${imagesResult.cid}/${tokenId}${ext}`;

        metadata.image = imageUrl;
        // For animated GIFs, also set animation_url
        if (ext === '.gif') {
          metadata.animation_url = imageUrl;
        }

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
      gatewayBaseURI: `${this.gateway}/${metadataResult.cid}/`,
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
