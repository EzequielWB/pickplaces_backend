# PickPlaces API

Express API for the PlacePicker app. Stores users, their saved places and their
preferences in JSON files under `data/`.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/places` | All available places |
| GET | `/users` | All users |
| POST | `/users` | Create a user. Body: `{ "name": "Ana" }` |
| DELETE | `/users/:userId` | Delete a user with their places and preferences |
| GET | `/user-places/:userId` | Places saved by a user |
| PUT | `/user-places/:userId` | Replace the places saved by a user. Body: `{ "places": [...] }` |
| GET | `/preferences/:userId` | A user's preferences |
| PUT | `/preferences/:userId` | Replace a user's preferences |

Preferences shape:

```json
{ "sortBy": "distance" }
```

`sortBy` is `distance` or `name`.

Images are served from the root, so `forest-waterfall.jpg` is available at
`/forest-waterfall.jpg`.

## Run locally

```bash
npm install
npm start
```

The API listens on `http://localhost:3000`.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on. Render sets this for you. |
| `FRONTEND_URL` | `*` | Allowed CORS origin. Set it to the Vercel URL in production. |

## Deploy on Render

1. New -> Web Service -> connect this repository.
2. Build command: `npm install`
3. Start command: `npm start`
4. Environment: `FRONTEND_URL` = your Vercel URL.
5. Copy the public URL (for example `https://pickplaces-api.onrender.com`) into
   the frontend's `VITE_API_BASE_URL`.

## Data persistence

Data lives in `data/*.json`. On Render's free plan the filesystem is ephemeral,
so every deploy or restart resets users, saved places and preferences back to
the committed files. That is fine for a demo; for real persistence, use a
database.
