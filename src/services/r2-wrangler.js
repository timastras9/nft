import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const execAsync = promisify(exec);

class R2WranglerService {
  constructor() {
    this.bucket = process.env.R2_BUCKET || 'ipfs';
    this.publicUrl = process.env.R2_PUBLIC_URL || 'https://ipfs.nsicorp.org';
    this.concurrency = Math.min(10, os.cpus().length); // Parallel uploads
  }

  async uploadFile(filePath, key) {
    try {
      const cmd = `wrangler r2 object put "${this.bucket}/${key}" --file="${filePath}" --remote`;
      await execAsync(cmd, { timeout: 60000 });

      return {
        key,
        url: `${this.publicUrl}/${key}`,
      };
    } catch (error) {
      console.error(`Failed to upload ${key}:`, error.message);
      throw error;
    }
  }

  async uploadDirectory(dirPath, prefix = '') {
    const files = await fs.readdir(dirPath);
    const results = [];
    const tasks = [];

    // Collect all files to upload
    for (const file of files) {
      const filePath = path.join(dirPath, file);
      const stat = await fs.stat(filePath);

      if (stat.isFile()) {
        const key = prefix ? `${prefix}/${file}` : file;
        tasks.push({ filePath, key });
      }
    }

    // Upload in parallel batches
    const startTime = Date.now();
    let completed = 0;

    for (let i = 0; i < tasks.length; i += this.concurrency) {
      const batch = tasks.slice(i, i + this.concurrency);

      const batchResults = await Promise.all(
        batch.map(async (task) => {
          const result = await this.uploadFile(task.filePath, task.key);
          completed++;
          const elapsed = (Date.now() - startTime) / 1000;
          const rate = completed / elapsed;
          console.log(`Uploaded ${completed}/${tasks.length}: ${task.key} (${rate.toFixed(1)}/sec)`);
          return result;
        })
      );

      results.push(...batchResults);
    }

    return {
      prefix,
      baseUrl: prefix ? `${this.publicUrl}/${prefix}` : this.publicUrl,
      files: results,
    };
  }

  async uploadCollection(collectionSlug, imagesDir, metadataDir) {
    console.log(`Uploading collection "${collectionSlug}" to R2 via wrangler...`);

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

  getUrl(key) {
    return `${this.publicUrl}/${key}`;
  }
}

export default new R2WranglerService();
