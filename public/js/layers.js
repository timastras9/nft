document.addEventListener('DOMContentLoaded', loadCollectionsList);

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

async function loadLayers() {
  const slug = document.getElementById('collectionSelect').value;
  if (!slug) {
    document.getElementById('layersView').innerHTML = '';
    return;
  }

  try {
    const res = await fetch(`/api/generator/layers/${slug}`);
    const data = await res.json();

    const view = document.getElementById('layersView');

    if (!data.layers || data.layers.length === 0) {
      view.innerHTML = `
        <div style="text-align: center; padding: 2rem; color: var(--warning);">
          <p>No layers found.</p>
          <p>Add trait images to: <code>collections/${slug}/layers/</code></p>
        </div>
      `;
      return;
    }

    view.innerHTML = data.layers.map(layer => `
      <div class="layer-card" style="background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 12px; padding: 1rem; margin-bottom: 1rem;">
        <h3>${layer.name}</h3>
        <p style="color: var(--text-secondary); margin-bottom: 1rem;">Folder: ${layer.folder}</p>
        <div class="traits-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.5rem;">
          ${layer.traits.map(trait => `
            <div class="trait-item" style="background: var(--bg-tertiary); padding: 0.5rem; border-radius: 6px;">
              <div style="font-weight: 500;">${trait.name}</div>
              <div style="font-size: 0.75rem; color: var(--text-secondary);">
                Weight: ${trait.weight}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  } catch (error) {
    document.getElementById('layersView').innerHTML = `
      <div style="color: var(--error);">Failed to load layers</div>
    `;
  }
}
