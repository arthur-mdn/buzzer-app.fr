# Getting Started with Buzzer-App
A buzzer-app with a server and a client.
Made with React, NodeJS and Socket.io.
Useful for quizzes and games for your parties like blind-test.

The BlindSet Studio team is taking over development of the phone buzzer to integrate it into their Mac app for quizzes and music rounds. Buzzer App will continue to receive security fixes. No further major updates are planned except by special request.

<a href="https://blindset.fr/buzzer-telephone-quiz/"><img src="client/public/blindset-studio.webp" alt="" width="32" height="32" align="middle" /> <strong>Explore the BlindSet Studio phone buzzer</strong></a>

Requires **Node.js 26+**.

## Installation
```bash
git clone https://github.com/arthur-mdn/buzzer-app.git
cd buzzer-app
```
### Install the server dependencies
```bash
cd server
npm install
```
> Duplicate `.env.example` to `.env` and set `DB_URI`, `CLIENT_URL=http://localhost:5174`, and a strong `JWT_SECRET` (32+ characters). Changing `JWT_SECRET` invalidates existing tokens. Leave `ADMIN_PASSWORD` empty to disable admin registration. In production, set `CLIENT_URL=https://buzzer-app.fr` (CORS). Known placeholder secrets are rejected at boot.

> Create a MongoDB database and update `DB_URI` in the server `.env` file.

### Install the client dependencies
```bash
cd client
npm install
```
> Duplicate `.env.example` to `.env` and update the environment variables. The Vite app listens on port **5174**.

## Execution

### Launch the server
```bash
cd server
node server.js
```

### Launch the client
```bash
cd client
npm run dev
```
Open [http://localhost:5174](http://localhost:5174) in your browser.

### Docker (development)
```bash
docker compose up --build
```
MongoDB is not published on the host in development; the API reaches it on the Docker network only.

## Room lists and activity

Deploy the client and API together. The authenticated routes `/user-servers`, `/public-servers` and `/admin-servers` now return `{ servers, page, hasMore }`. Pages start at `?page=1` and contain up to 25 summaries. The admin list requires at least one online member, including the host. Observers do not count.

Mongoose builds the indexes on startup. Existing records keep their original dates. No historical activity dates are inferred and no expiration policy is enabled.

- `users.lastSeenAt` tracks presence, with heartbeat writes limited to once per minute per socket.
- `gameservers.lastActivityAt` tracks creation, joins, configuration and game actions. A disconnect or server restart does not refresh it.
- `gameservers.players[].lastScoreAt` records the latest award or deduction. Each effective change also creates a `scoreevents` record with `server`, `user`, `kind`, `delta`, `scoreAfter` and `awardedAt`. Resetting a score preserves the log. Pending writes are retried on the next answer or server restart.

For integration tests, run `BUZZER_INTEGRATION_DB=mongodb://127.0.0.1:27017/buzzer-test npm test` from `server/` against a disposable MongoDB instance.
