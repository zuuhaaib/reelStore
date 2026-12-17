# Reel Store: EECS 4413 e-store

A film store selling physical media (Blu-ray, 4K UHD, DVD, posters).

- `server/`: Express API in TypeScript (Node runs `.ts` directly). Layers: `routes/` (controllers) → `services/` → `daos/` → SQLite (`node:sqlite`).
- `web/`: React + Vite front end. Talks to the back end only through `/api` (see `web/src/api.ts`).
- `payment/`: the fake payment service, a separate Express app (`POST /pay`, port 4000).
- `docs/API.md`: the API contract both of us build against. `docs/DEPLOY.md`: Docker and deployment.

## Try it online

Deployed on Render: **https://reelstore.onrender.com**. Sign in with the test accounts below.

The payment service runs separately and has no web page of its own. To check that it is running, open https://reelstore-payment.onrender.com/health: it shows `{"ok":true}`.

On Render's free plan a service that has not been used for 15 minutes goes to sleep, so the first page can take about a minute to load. The store wakes the payment service when it starts; if a checkout right after that says the payment service is unavailable, wait a minute and try again. The database goes back to the demo data whenever the service restarts.

## Get the code

```sh
git clone https://github.com/zuuhaaib/reelStore.git
cd reelStore
```

Or on GitHub: **Code → Download ZIP**, unzip it, and open a terminal in the unzipped folder (`reelStore-main`). Then run it with Node (below) or with Docker.

## Run it

Needs Node 24 or newer.

```sh
npm install
npm run dev:server   # API on http://localhost:3000
npm run dev:web      # site on http://localhost:5173 (proxies /api to :3000)
npm run dev:payment  # payment service on http://localhost:4000 (checkout needs it)
npm test             # backend + payment tests
```

The database is created and seeded at `server/data/estore.db` on first start. Delete that file to reset it.
Set `DB_PATH` to use a different file.

Production: `npm run build` then `npm start`; Express serves `web/dist` on the same port.
Set `NODE_ENV=production` and a real `SESSION_SECRET`.

## Run with Docker

Needs only [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows, macOS or Linux), started and running. No Node.js or database to install.

1. In the `reelStore` folder, build and start the store and the payment service:

   ```sh
   docker compose up --build
   ```

   The first build takes a few minutes. It is ready when the log shows:

   ```
   payment-1  | Payment service listening on http://localhost:4000
   app-1      | API listening on http://localhost:3000
   ```

2. Open **http://localhost:3000** and sign in with an account below.
3. To stop: press `Ctrl+C`, or run `docker compose down` from another terminal.

| Command | What it does |
|---|---|
| `docker compose up -d --build` | Start in the background |
| `docker compose logs -f` | Follow the logs of a background run |
| `docker compose down` | Stop and remove the containers (data is kept) |
| `docker compose down -v` | Stop and also delete the database; it is recreated with the demo data on the next start |

Two containers run: `app` (website and REST API, port 3000) and `payment` (payment service, port 4000, reachable only from the store). The SQLite database is kept in the Docker volume `estore-data`. Optional: put `SESSION_SECRET=any-long-random-string` in a `.env` file in the `reelStore` folder to use your own session secret. More options, including cloud hosting: `docs/DEPLOY.md`.

## Test accounts (seed data)

| Email | Password | Role |
|---|---|---|
| admin@estore.test | admin123 | admin |
| jane@estore.test | password123 | customer (card 4111…1111, 2 past orders) |

## Account, admin and payment

- **Account**: after signing in, click **Account** at the top. Change your name, address and saved card, and see your past orders.
- **Admin**: sign in as `admin@estore.test` and click **Admin** at the top.
  - **Sales**: all orders, filtered by customer, item or date, with totals, charts and CSV / PDF export.
  - **Customers**: view and edit a customer's details, address and card.
  - **Inventory**: add items, edit them and restock.
  - **Stock history**: every stock change (orders, restocks, edits).
- **Payment**: every 3rd payment is declined on purpose ("Credit Card Authorization Failed."), as the project spec asks. Press **Try again** and it goes through.

## Adding a feature

1. SQL goes in a DAO under `server/src/daos/` (nothing else touches the database).
2. Rules and validation in a service under `server/src/services/`; throw `HttpError(status, message)` for client errors.
3. Route in `server/src/routes/`, mounted in `server/src/app.ts`.
4. Page in `web/src/pages/`, route in `web/src/App.tsx`.
5. Tests in `server/test/` and the endpoint in `docs/API.md`.
