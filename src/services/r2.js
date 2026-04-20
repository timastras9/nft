import { S3Client, PutObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import fs from 'fs/promises';
import path from 'path';

class R2Service {
  constructor() {
    this.client = null;
    this.bucket = process.env.R2_BUCKET || 'nft-assets';
    this.publicUrl = process.env.R2_PUBLIC_URL || 'https://nft.nsicorp.com';
  }

  connect() {
    if (this.client) return this.client;

    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error('R2 credentials not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY in .env');
    }

    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    console.log('Connected to Cloudflare R2');
    return this.client;
  }

  async uploadFile(filePath, key) {
    this.connect();

    const content = await fs.readFile(filePath);
    const contentType = this.getContentType(filePath);

    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: content,
      ContentType: contentType,
    }));

    return {
      key,
      url: `${this.publicUrl}/${key}`,
    };
  }

  async uploadBuffer(buffer, key, contentType = 'application/octet-stream') {
    this.connect();

    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }));

    return {
      key,
      url: `${this.publicUrl}/${key}`,
    };
  }

  async uploadJSON(data, key) {
    this.connect();

    const content = JSON.stringify(data, null, 2);

    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: content,
      ContentType: 'application/json',
    }));

    return {
      key,
      url: `${this.publicUrl}/${key}`,
    };
  }

  async uploadDirectory(dirPath, prefix = '') {
    this.connect();

    const files = await fs.readdir(dirPath);
    const results = [];

    for (const file of files) {
      const filePath = path.join(dirPath, file);
      const stat = await fs.stat(filePath);

      if (stat.isFile()) {
        const key = prefix ? `${prefix}/${file}` : file;
        const result = await this.uploadFile(filePath, key);
        results.push(result);
        console.log(`Uploaded: ${key}`);
      }
    }

    return {
      prefix,
      baseUrl: prefix ? `${this.publicUrl}/${prefix}` : this.publicUrl,
      files: results,
    };
  }

  async uploadCollection(collectionSlug, imagesDir, metadataDir) {
    console.log(`Uploading collection "${collectionSlug}" to R2...`);

    // Upload images
    console.log('Uploading images...');
    const imagesResult = await this.uploadDirectory(imagesDir, `${collectionSlug}/images`);
    console.log(`Uploaded ${imagesResult.files.length} images`);

    // Determine file extension
    const imageFiles = await fs.readdir(imagesDir);
    const firstImage = imageFiles.find(f => f.match(/\.(png|gif|jpg|jpeg|webp)$/i));
    const ext = firstImage ? path.extname(firstImage) : '.png';

    // Update metadata with R2 URLs
    const metadataFiles = await fs.readdir(metadataDir);
    for (const file of metadataFiles) {
      if (file.endsWith('.json')) {
        const metadataPath = path.join(metadataDir, file);
        const metadata = JSON.parse(await fs.readFile(metadataPath, 'utf-8'));

        const tokenId = path.basename(file, '.json');
        const imageUrl = `${this.publicUrl}/${collectionSlug}/images/${tokenId}${ext}`;

        metadata.image = imageUrl;
        if (ext === '.gif') {
          metadata.animation_url = imageUrl;
        }

        await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));
      }
    }

    // Upload metadata
    console.log('Uploading metadata...');
    const metadataResult = await this.uploadDirectory(metadataDir, `${collectionSlug}/metadata`);
    console.log(`Uploaded ${metadataResult.files.length} metadata files`);

    return {
      collection: collectionSlug,
      images: imagesResult,
      metadata: metadataResult,
      baseURI: `${this.publicUrl}/${collectionSlug}/metadata/`,
      imagesBaseURI: `${this.publicUrl}/${collectionSlug}/images/`,
    };
  }

  getContentType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const types = {
      '.gif': 'image/gif',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.json': 'application/json',
      '.html': 'text/html',
    };
    return types[ext] || 'application/octet-stream';
  }

  getUrl(key) {
    return `${this.publicUrl}/${key}`;
  }
}

export default new R2Service();
