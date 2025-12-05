document.addEventListener('DOMContentLoaded', () => {
  loadCollectionsList();

  // Check for collection in URL
  const params = new URLSearchParams(window.location.search);
  const collection = params.get('collection');
  if (collection) {
    document.getElementById('collectionSelect').value = collection;
    loadCollection();
  }
});

async function loadCollectionsList() {
  try {
    const res = await fetch('/api/collection');
    const data = await res.json();

    const select = document.getElementById('collectionSelect');
    data.collections.forEach(c => {
      const option = document.createElement('option');
      option.value = c.slug;
      option.textContent = c.name || c.slug;
      select.appendChild(option);
    });
  } catch (error) {
    console.error('Failed to load collections:', error);
  }
}

async function loadCollection() {
  const slug = document.getElementById('collectionSelect').value;
  if (!slug) {
    document.getElementById('collectionInfo').style.display = 'none';
    return;
  }

  try {
    const res = await fetch(`/api/collection/${slug}`);
    const data = await res.json();

    document.getElementById('infoName').textContent = data.name;
    document.getElementById('infoSize').textContent = data.size || '-';
    document.getElementById('infoGenerated').textContent = data.generated || 0;
    document.getElementById('infoStatus').textContent = data.status || 'created';

    document.getElementById('generateSize').value = Math.min(data.size || 100, 100);

    document.getElementById('collectionInfo').style.display = 'block';

    // Load layers
    await loadLayers(slug);
  } catch (error) {
    console.error('Failed to load collection:', error);
  }
}

async function loadLayers(slug) {
  try {
    const res = await fetch(`/api/generator/layers/${slug}`);
    const data = await res.json();

    const layersList = document.getElementById('layersList');

    if (!data.layers || data.layers.length === 0) {
      layersList.innerHTML = '<p style="color: var(--warning)">No layers found. Add images to the layers folder.</p>';
      return;
    }

    layersList.innerHTML = data.layers.map(layer => `
      <div class="layer-item">
        <div class="layer-name">${layer.name}</div>
        <div class="layer-traits">${layer.traits.length} traits</div>
      </div>
    `).join('');
  } catch (error) {
    document.getElementById('layersList').innerHTML = '<p style="color: var(--error)">Failed to load layers</p>';
  }
}

async function previewRandom() {
  const slug = document.getElementById('collectionSelect').value;
  if (!slug) return;

  const previewArea = document.getElementById('previewArea');
  previewArea.innerHTML = '<p>Generating...</p>';

  try {
    const res = await fetch(`/api/generator/preview/${slug}`);
    const data = await res.json();

    if (data.error) {
      previewArea.innerHTML = `<p style="color: var(--error)">${data.error}</p>`;
      return;
    }

    previewArea.innerHTML = `<img src="${data.image}" alt="Preview">`;

    const traitsEl = document.getElementById('previewTraits');
    traitsEl.innerHTML = data.traits.map(t => `
      <span class="trait-tag">${t.layer}: ${t.trait}</span>
    `).join('');
  } catch (error) {
    previewArea.innerHTML = '<p style="color: var(--error)">Failed to generate preview</p>';
  }
}

async function generateCollection() {
  const slug = document.getElementById('collectionSelect').value;
  const size = parseInt(document.getElementById('generateSize').value);

  if (!slug) return;

  if (!confirm(`Generate ${size} NFTs for "${slug}"? This may take a while.`)) return;

  const progressSection = document.getElementById('generateProgress');
  progressSection.style.display = 'block';

  try {
    const res = await fetch(`/api/generator/generate/${slug}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ size }),
    });

    const data = await res.json();

    if (data.error) {
      alert('Error: ' + data.error);
    } else {
      alert(`Generated ${data.size} NFTs!\n\nImages: ${data.imagesDir}\nMetadata: ${data.metadataDir}`);
      loadCollection();
    }
  } catch (error) {
    alert('Generation failed');
  } finally {
    progressSection.style.display = 'none';
  }
}
