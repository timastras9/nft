document.addEventListener('DOMContentLoaded', () => {
  loadCollectionsList();

  const params = new URLSearchParams(window.location.search);
  const collection = params.get('collection');
  if (collection) {
    document.getElementById('collectionSelect').value = collection;
    loadDeployStatus();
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

async function loadDeployStatus() {
  const slug = document.getElementById('collectionSelect').value;
  if (!slug) {
    document.getElementById('deployInfo').style.display = 'none';
    return;
  }

  try {
    const res = await fetch(`/api/deploy/status/${slug}`);
    const data = await res.json();

    document.getElementById('deployInfo').style.display = 'block';

    // Update status checklist
    updateStatus('statusGenerated', ['generated', 'uploaded', 'deployed'].includes(data.status));
    updateStatus('statusUploaded', ['uploaded', 'deployed'].includes(data.status));
    updateStatus('statusDeployed', data.status === 'deployed');

    // Show/hide sections based on status
    document.getElementById('ipfsSection').style.display =
      data.status === 'generated' ? 'block' : 'none';

    document.getElementById('deploySection').style.display =
      data.status === 'uploaded' ? 'block' : 'none';

    // Show contract info if deployed
    if (data.contract) {
      showContractInfo(data.contract);
    } else {
      document.getElementById('contractInfo').style.display = 'none';
    }

    // Load gas estimate
    if (data.status === 'uploaded') {
      loadGasEstimate(slug);
    }
  } catch (error) {
    console.error('Failed to load deploy status:', error);
  }
}

function updateStatus(elementId, complete) {
  const el = document.getElementById(elementId);
  if (complete) {
    el.classList.add('complete');
    el.querySelector('.status-icon').textContent = '✓';
  } else {
    el.classList.remove('complete');
    el.querySelector('.status-icon').textContent = '○';
  }
}

async function loadGasEstimate(slug) {
  try {
    const res = await fetch(`/api/deploy/estimate/${slug}`);
    const data = await res.json();

    document.getElementById('gasEstimate').innerHTML = `
      <p>Estimated cost: ~${parseFloat(data.estimatedCostEth).toFixed(4)} ETH</p>
    `;
  } catch (error) {
    document.getElementById('gasEstimate').innerHTML = '<p>Could not estimate gas</p>';
  }
}

async function uploadToIPFS() {
  const slug = document.getElementById('collectionSelect').value;
  if (!slug) return;

  if (!confirm('Upload collection to IPFS? This may take a while for large collections.')) return;

  try {
    const res = await fetch(`/api/ipfs/upload/${slug}`, {
      method: 'POST',
    });

    const data = await res.json();

    if (data.error) {
      alert('Error: ' + data.error);
    } else {
      alert(`Uploaded to IPFS!\n\nImages CID: ${data.images.cid}\nMetadata CID: ${data.metadata.cid}\nBase URI: ${data.baseURI}`);
      loadDeployStatus();
    }
  } catch (error) {
    alert('Upload failed. Make sure your IPFS node is running.');
  }
}

async function prepareDeployment() {
  const slug = document.getElementById('collectionSelect').value;
  const symbol = document.getElementById('symbol').value;
  const mintPrice = document.getElementById('mintPrice').value;

  if (!slug) return;

  try {
    const res = await fetch(`/api/deploy/deploy/${slug}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol, mintPrice }),
    });

    const data = await res.json();

    if (data.error) {
      alert('Error: ' + data.error);
    } else {
      document.getElementById('deployCommand').style.display = 'block';
      document.getElementById('commandText').textContent = data.command;
    }
  } catch (error) {
    alert('Failed to prepare deployment');
  }
}

function showContractInfo(contract) {
  document.getElementById('contractInfo').style.display = 'block';
  document.getElementById('contractAddress').textContent = contract.address;
  document.getElementById('contractNetwork').textContent = contract.network;
  document.getElementById('etherscanLink').href = contract.etherscanUrl;
  document.getElementById('openseaLink').href = contract.openseaUrl;

  document.getElementById('deployCommand').style.display = 'none';
}

function copyCommand() {
  const command = document.getElementById('commandText').textContent;
  navigator.clipboard.writeText(command).then(() => {
    alert('Command copied to clipboard!');
  });
}
