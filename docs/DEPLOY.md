# Running with Docker and deploying

Two images, both built from the repo root:

| Image | Dockerfile | What it runs | Port |
|---|---|---|---|
| app | `Dockerfile` | Express API + the built React site on one port | `PORT` (default 3000) |
| payment | `payment/Dockerfile` | the fake payment service (`POST /pay`) | `PORT` (default 4000) |

Environment variables for **app**:

| Variable | Needed | Meaning |
|---|---|---|
| `SESSION_SECRET` | yes in public deployments | any long random string; signs the login cookie. Docker Compose falls back to a fixed local value; set your own in a `.env` file |
| `PAYMENT_URL` | yes | where the payment service lives, e.g. `http://payment:4000` |
| `DB_PATH` | no | SQLite file, default `/data/estore.db` in the image. Mount a volume on `/data` to keep data |
| `COOKIE_SECURE` | no | `false` only when serving plain `http://` (local Docker). Leave unset behind HTTPS |

A new, empty database is created and seeded with the demo items and test accounts on first start.

## 1. Locally with Docker Compose

```sh
docker compose up --build
```

Works the same on Windows, macOS and Linux. Open http://localhost:3000. Sign in as `admin@estore.test` / `admin123` for the admin pages.
Data lives in the `estore-data` volume; `docker compose down -v` wipes it (it reseeds on next start).

## 2. Public deployment on Render (free, HTTPS included)

Render's free web services run Docker images and come with an `https://<name>.onrender.com` address, no credit card.
Trade-offs of the free tier: services sleep when idle and take a while to wake, and the disk is not
persistent, so the database goes back to the seeded demo data whenever the service restarts or redeploys.
That is fine for a demo; for lasting data use a paid instance with a disk mounted at `/data`.

Deploy `main` after the PR is merged. Create two **Web Services** from this GitHub repo (Runtime: **Docker**, instance type: **Free**):

1. **reelstore-payment**
   - Dockerfile path: `./payment/Dockerfile`, build context: `.` (repo root)
   - No environment variables needed. Render sets `PORT` itself and the service reads it.
   - After it deploys, copy its URL and check `https://reelstore-payment.onrender.com/health` returns `{"ok":true}`.
2. **reelstore** (the store)
   - Dockerfile path: `./Dockerfile`, build context: `.`
   - Environment variables:
     - `SESSION_SECRET` = a long random string (Render can generate one)
     - `PAYMENT_URL` = the payment service URL from step 1 (no trailing slash needed)
   - Do **not** set `COOKIE_SECURE`: Render serves HTTPS, so Secure cookies work.

The store keeps the payment service awake: in production it calls the payment service's `/health` when it
starts and every 10 minutes after (`server/src/paymentClient.ts`), so a checkout does not hit a sleeping
payment service while the store is in use. Before a demo, open the store a minute early so it is awake.

Live deployment: https://reelstore.onrender.com (store). Payment service health check: https://reelstore-payment.onrender.com/health
(shows `{"ok":true}`; the payment service has no web page of its own, so its bare URL answers `{"error":"Not found"}`).

## 3. Any Linux server with Docker (VM from a cloud provider)

```sh
git clone https://github.com/zuuhaaib/reelStore.git && cd reelStore
echo "SESSION_SECRET=$(openssl rand -hex 32)" > .env   # a real secret for a server
docker compose up -d --build
```

The store is on port 3000. Without HTTPS, keep `COOKIE_SECURE: "false"` (as in `docker-compose.yml`) or logins won't stick.
With a domain name, put a reverse proxy that does HTTPS in front (for example Caddy) and remove `COOKIE_SECURE`.

## Checking the images without a full deploy

```sh
docker build -t reelstore .
docker build -f payment/Dockerfile -t reelstore-payment .
docker run --rm -p 4000:4000 reelstore-payment                # then: curl localhost:4000/health
```
