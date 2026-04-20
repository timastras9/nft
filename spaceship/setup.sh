#!/bin/bash
# IPFS Setup Script for Spaceship Server
# Run this on your nsicorp.com server

set -e

echo "=== NFT IPFS Server Setup ==="

# Check if docker is installed
if ! command -v docker &> /dev/null; then
    echo "Installing Docker..."
    curl -fsSL https://get.docker.com -o get-docker.sh
    sudo sh get-docker.sh
    sudo usermod -aG docker $USER
    rm get-docker.sh
fi

# Check if docker-compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "Installing Docker Compose..."
    sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    sudo chmod +x /usr/local/bin/docker-compose
fi

# Create directories
mkdir -p ssl

# Create IPFS config script
cat > ipfs-config.sh << 'EOF'
#!/bin/sh
ipfs config --json API.HTTPHeaders.Access-Control-Allow-Origin '["*"]'
ipfs config --json API.HTTPHeaders.Access-Control-Allow-Methods '["GET", "POST", "PUT"]'
ipfs config --json API.HTTPHeaders.Access-Control-Allow-Headers '["Authorization"]'
ipfs config Addresses.API /ip4/0.0.0.0/tcp/5001
ipfs config Addresses.Gateway /ip4/0.0.0.0/tcp/8080
EOF
chmod +x ipfs-config.sh

echo ""
echo "=== DNS Setup Required ==="
echo "Add an A record for ipfs.nsicorp.com pointing to this server's IP"
echo ""

# Get SSL certificate
echo "Getting SSL certificate for ipfs.nsicorp.com..."
echo "Make sure DNS is configured first!"
read -p "Press enter when DNS is ready, or Ctrl+C to skip SSL for now..."

# Start with temp nginx for certbot
docker run -d --name temp-nginx -p 80:80 -v $(pwd)/certbot-webroot:/var/www/certbot nginx:alpine sh -c 'mkdir -p /var/www/certbot/.well-known/acme-challenge && nginx -g "daemon off;"'

# Get certificate
docker run --rm -v $(pwd)/ssl:/etc/letsencrypt -v $(pwd)/certbot-webroot:/var/www/certbot certbot/certbot certonly --webroot -w /var/www/certbot -d ipfs.nsicorp.com --agree-tos --email admin@nsicorp.com --non-interactive

# Stop temp nginx
docker stop temp-nginx && docker rm temp-nginx
rm -rf certbot-webroot

echo ""
echo "=== Starting Services ==="
docker-compose up -d

echo ""
echo "=== Setup Complete ==="
echo ""
echo "IPFS Gateway: https://ipfs.nsicorp.com/ipfs/<CID>"
echo "IPFS API:     https://ipfs.nsicorp.com:5001"
echo ""
echo "Test with: curl https://ipfs.nsicorp.com/api/v0/id"
