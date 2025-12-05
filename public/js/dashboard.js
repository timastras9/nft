document.addEventListener('DOMContentLoaded', () => {
  loadCollections();
  checkIPFS();
});

async function loadCollections() {
  try {
    const res = await fetch('/api/collection');
    const data = await res.json();

    document.getElementById('collectionCount').textContent = data.collections.length;

    const recentEl = document.getElementById('recentCollections');
    if (data.collections.length === 0) {
      recentEl.innerHTML = '<p>No collections yet. <a href="/collections">Create one</a></p>';
      return;
    }

    recentEl.innerHTML = data.collections.slice(0, 5).map(c => `
      <div class="collection-item">
        <div>
          <strong>${c.name || c.slug}</strong>
          <span class="status-badge ${c.status}">${c.status || 'created'}</span>
        </div>
        <a href="/generate?collection=${c.slug}" class="btn btn-secondary">View</a>
      </div>
    `).join('');
  } catch (error) {
    console.error('Failed to load collections:', error);
  }
}

async function checkIPFS() {
  try {
    const res = await fetch('/api/ipfs/status');
    const data = await res.json();

    document.getElementById('ipfsStatus').textContent = data.connected ? 'Connected' : 'Disconnected';
    document.getElementById('ipfsStatus').style.color = data.connected ? 'var(--success)' : 'var(--error)';
  } catch (error) {
    document.getElementById('ipfsStatus').textContent = 'Offline';
    document.getElementById('ipfsStatus').style.color = 'var(--error)';
  }
}
