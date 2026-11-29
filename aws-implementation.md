# SpotMe Backend — AWS EC2 Deployment Guide (`aws-implementation`)

This guide explains how to deploy the SpotMe Node.js/Express backend (`backend/`) to **Amazon Web Services (AWS EC2)**, including the setup that already exists in this repository.

---

## 1. What Already Exists in Your Project

Your codebase is already prepared for AWS EC2:

- **`backend/server.js`**
  - Reads `DEPLOY_TARGET` (or defaults to `aws` when `NODE_ENV=production` and `VERCEL` is not set).
  - When `DEPLOY_TARGET=aws`, it calls `app.listen(PORT, '0.0.0.0')` and sets long HTTP timeouts (`15 minutes` request timeout, `120s` keep-alive) for large uploads.
- **`backend/spotme-server.pem`**
  - Your EC2 SSH private key is already stored locally (and safely ignored by `.gitignore` via `*.pem`).
- **Database & File Storage**
  - Database: **Neon PostgreSQL** (`DATABASE_URL` in `backend/.env`) — already hosted externally, so you don't need to install PostgreSQL on EC2.
  - File Storage: **Cloudflare R2** — already hosted externally, so you don't need AWS S3.
- **GitHub Actions History**
  - Commit `5f7c9ef` previously used `appleboy/ssh-action` in `.github/workflows/deploy-backend.yml` to SSH into EC2, run `git pull origin main`, `npm install --omit=dev`, and `pm2 reload spotme-backend --update-env`.

---

## 2. Architecture Overview

```text
Expo Mobile App / Admin Panel
        │
        ▼  HTTPS (port 443)
  spotme-api.duckdns.org  (or your custom domain / EC2 IP)
        │
        ▼
  Nginx (Reverse Proxy + SSL via Let's Encrypt)
        │
        ▼  HTTP (localhost:5000)
  PM2 (Process Manager keeping `node server.js` alive 24/7)
        │
        ├──▶ Neon PostgreSQL (DATABASE_URL)
        └──▶ Cloudflare R2 (Images, GIFs, APK/AAB builds)
```

---

## 3. Step 1 — Launch an AWS EC2 Instance

1. Log in to the **AWS Management Console** → open **EC2**.
2. Click **Launch instance**:
   - **Name:** `spotme-backend`
   - **AMI:** **Ubuntu Server 24.04 LTS** (or 22.04 LTS)
   - **Instance type:** `t2.micro` / `t3.micro` (Free Tier) or `t3.small` (recommended if running heavy AI/GIF processing)
   - **Key pair:** Select `spotme-server` (or create a new `.pem` key and save it as `backend/spotme-server.pem`)
3. **Network / Security Group** — Allow these inbound rules:
   | Type | Port | Source | Purpose |
   |---|---|---|---|
   | SSH | `22` | My IP (or `0.0.0.0/0` if using GitHub Actions) | SSH & CI/CD deploy |
   | HTTP | `80` | `0.0.0.0/0` | Certbot SSL verification & HTTP redirect |
   | HTTPS | `443` | `0.0.0.0/0` | Production API traffic |
4. Click **Launch instance** and note your **Public IPv4 address** (and optionally attach an **Elastic IP** so the IP never changes if the instance reboots).

---

## 4. Step 2 — Connect to EC2 via SSH (Windows PowerShell)

Windows requires strict permissions on `.pem` files before SSH will accept them. Run this once in PowerShell:

```powershell
cd "d:\New Projects\spotme\backend"

# Fix permissions on the .pem key
icacls .\spotme-server.pem /inheritance:r
icacls .\spotme-server.pem /grant:r "$($env:USERNAME):(R)"

# Connect to your EC2 instance
ssh -i .\spotme-server.pem ubuntu@YOUR_EC2_PUBLIC_IP
```

---

## 5. Step 3 — Install Node.js, PM2, Nginx, and Git on EC2

Once inside the EC2 Ubuntu terminal, run:

```bash
# Update system packages
sudo apt update && sudo apt upgrade -y

# Install Git and Nginx
sudo apt install -y git nginx

# Install Node.js 20 LTS (or 22 LTS)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verify versions
node -v
npm -v

# Install PM2 globally (process manager)
sudo npm install -g pm2
```

---

## 6. Step 4 — Clone the Repository & Configure `backend/.env`

```bash
# Clone into home directory (matches ~/spotme/backend used in CI)
cd ~
git clone https://github.com/alen899-my/spotme.git
cd ~/spotme/backend

# Install production dependencies
npm install --omit=dev
```

Create the production `.env` file on the server:

```bash
nano ~/spotme/backend/.env
```

Paste your environment variables from your local `backend/.env`, making sure these two lines are set for AWS:

```env
NODE_ENV=production
DEPLOY_TARGET=aws
PORT=5000
```

*(Save in `nano` with `Ctrl + O`, `Enter`, then `Ctrl + X`.)*

---

## 7. Step 5 — Run the Backend with PM2

Start the Express server under PM2 so it stays running in the background and restarts automatically on crashes or server reboots:

```bash
cd ~/spotme/backend

# Start the app with name "spotme-backend"
pm2 start server.js --name spotme-backend

# Save the process list
pm2 save

# Generate & run the startup script so PM2 boots on EC2 restart
pm2 startup
# (Copy and run the `sudo env PATH=...` command that PM2 prints)
```

Verify it is running locally on the EC2 machine:

```bash
pm2 status
curl http://localhost:5000/api/health
```

---

## 8. Step 6 — Domain (DuckDNS), Nginx Reverse Proxy & HTTPS (SSL)

Mobile apps and browsers require **HTTPS**, not raw `http://IP:5000`.

### 8.1 Point DuckDNS to Your EC2 IP
1. Go to [duckdns.org](https://www.duckdns.org) and log in.
2. Point your subdomain (e.g. `spotme-api.duckdns.org`) to your **EC2 Public IPv4 address**.

### 8.2 Configure Nginx
Create an Nginx site config:

```bash
sudo nano /etc/nginx/sites-available/spotme-api
```

Paste:

```nginx
server {
    listen 80;
    server_name spotme-api.duckdns.org;

    # Allow large APK/AAB/GIF uploads if uploading directly to EC2
    client_max_body_size 600M;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;

        # Match server.js 15-minute timeout for large uploads / AI tasks
        proxy_read_timeout 900s;
        proxy_connect_timeout 900s;
        proxy_send_timeout 900s;
    }
}
```

Enable the site and reload Nginx:

```bash
sudo ln -s /etc/nginx/sites-available/spotme-api /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

### 8.3 Enable Free HTTPS with Let's Encrypt (Certbot)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d spotme-api.duckdns.org
```

Test your live HTTPS endpoint from anywhere:
```bash
curl https://spotme-api.duckdns.org/api/health
```

---

## 9. Step 7 — Automatic Deployment via GitHub Actions

If you want `git push` to `main` (touching `backend/**`) to auto-deploy to AWS EC2 instead of Vercel:

1. In `.github/workflows/deploy-backend.yml`, use:

```yaml
name: Deploy Backend to AWS EC2

on:
  push:
    branches:
      - main
    paths:
      - 'backend/**'
      - '.github/workflows/deploy-backend.yml'

jobs:
  deploy:
    name: Deploy to EC2 via SSH
    runs-on: ubuntu-latest
    steps:
      - name: SSH and Update Server
        uses: appleboy/ssh-action@master
        with:
          host: ${{ secrets.EC2_HOST }}
          username: ${{ secrets.EC2_USER }}
          key: ${{ secrets.EC2_SSH_KEY }}
          script: |
            echo "🚀 Connecting to SpotMe EC2 Instance..."
            cd ~/spotme/backend
            echo "📥 Pulling latest changes from main branch..."
            git pull origin main
            echo "📦 Installing any new dependencies..."
            npm install --omit=dev
            echo "🔄 Reloading PM2 backend service with zero downtime..."
            pm2 reload spotme-backend --update-env
            echo "✅ Deployment completed successfully!"
```

2. Add these secrets in **GitHub → Repo → Settings → Secrets and variables → Actions**:
   - `EC2_HOST` → Your EC2 Public IP or `spotme-api.duckdns.org`
   - `EC2_USER` → `ubuntu`
   - `EC2_SSH_KEY` → Full contents of `backend/spotme-server.pem` (including `-----BEGIN RSA PRIVATE KEY-----` and `-----END RSA PRIVATE KEY-----`)

---

## 10. Step 8 — Point App & Admin Panel to AWS

Whenever you want the mobile app and admin panel to talk to your AWS backend:

- **`mobile/.env` (Expo app):**
  ```env
  EXPO_PUBLIC_API_URL=https://spotme-api.duckdns.org/api
  ```
- **`mobile/eas.json` (`preview` and `production`):**
  ```json
  "EXPO_PUBLIC_API_URL": "https://spotme-api.duckdns.org/api"
  ```
- **`admin/.env.local` (and Admin Vercel Dashboard):**
  ```env
  NEXT_PUBLIC_API_URL=https://spotme-api.duckdns.org/api
  ```

---

## 11. Useful Day-to-Day Commands on EC2

```bash
# View live backend logs
pm2 logs spotme-backend

# Check status & memory/CPU usage
pm2 status

# Manually pull and restart after changes
cd ~/spotme/backend && git pull origin main && npm install --omit=dev && pm2 reload spotme-backend --update-env

# Check Nginx error logs if 502 Bad Gateway happens
sudo tail -n 50 /var/log/nginx/error.log
```
