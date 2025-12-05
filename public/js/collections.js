document.addEventListener('DOMContentLoaded', loadCollections);

async function loadCollections() {
  try {
    const res = await fetch('/api/collection');
    const data = await res.json();

    const listEl = document.getElementById('collectionsList');

    if (data.collections.length === 0) {
      listEl.innerHTML = '<p>No collections yet. Click "New Collection" to create one.</p>';
      return;
    }

    listEl.innerHTML = data.collections.map(c => `
      <div class="collection-card">
        <div class="collection-card-image">🖼️</div>
        <div class="collection-card-content">
          <h3>${c.name || c.slug}</h3>
          <p>${c.description || 'No description'}</p>
          <div class="collection-meta">
            <span>Size: ${c.size || '-'}</span>
            <span class="status-badge ${c.status}">${c.status || 'created'}</span>
          </div>
          <div style="margin-top: 1rem; display: flex; gap: 0.5rem;">
            <a href="/generate?collection=${c.slug}" class="btn btn-primary">Generate</a>
            <a href="/deploy?collection=${c.slug}" class="btn btn-secondary">Deploy</a>
            <button class="btn btn-secondary" onclick="deleteCollection('${c.slug}')" style="margin-left: auto;">Delete</button>
          </div>
        </div>
      </div>
    `).join('');
  } catch (error) {
    console.error('Failed to load collections:', error);
  }
}

function showCreateModal() {
  document.getElementById('createModal').style.display = 'flex';
}

function hideCreateModal() {
  document.getElementById('createModal').style.display = 'none';
}

async function createCollection(event) {
  event.preventDefault();

  const form = event.target;
  const data = {
    name: form.name.value,
    description: form.description.value,
    size: parseInt(form.size.value),
    royaltyBps: parseInt(form.royaltyBps.value) * 100,
    royaltyAddress: form.royaltyAddress.value,
    externalUrl: form.externalUrl.value,
  };

  try {
    const res = await fetch('/api/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    const result = await res.json();

    if (res.ok) {
      hideCreateModal();
      form.reset();
      loadCollections();
      alert(`Collection "${result.name}" created!\n\nNext: Add layer images to:\ncollections/${result.slug}/layers/`);
    } else {
      alert('Error: ' + result.error);
    }
  } catch (error) {
    alert('Failed to create collection');
  }
}

async function deleteCollection(slug) {
  if (!confirm(`Delete collection "${slug}"? This cannot be undone.`)) return;

  try {
    const res = await fetch(`/api/collection/${slug}`, {
      method: 'DELETE',
    });

    if (res.ok) {
      loadCollections();
    } else {
      const data = await res.json();
      alert('Error: ' + data.error);
    }
  } catch (error) {
    alert('Failed to delete collection');
  }
}

// Close modal on outside click
document.getElementById('createModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'createModal') {
    hideCreateModal();
  }
});
