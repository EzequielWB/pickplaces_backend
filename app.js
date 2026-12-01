import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(APP_DIR, 'data');

const FILES = {
  places: path.join(DATA_DIR, 'places.json'),
  users: path.join(DATA_DIR, 'users.json'),
  userPlaces: path.join(DATA_DIR, 'user-places.json'),
  preferences: path.join(DATA_DIR, 'preferences.json'),
};

const DEFAULT_PREFERENCES = { sortBy: 'distance' };
const SORT_MODES = ['distance', 'name'];
const MAX_NAME_LENGTH = 100;

const app = express();

app.use(express.static(path.join(APP_DIR, 'images')));
app.use(express.json());

app.use((req, res, next) => {
  // Browsers compare origins exactly, so a trailing slash in the env var would break CORS.
  const allowedOrigin = (process.env.FRONTEND_URL || '*').replace(/\/$/, '');

  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

const readJson = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));

const writeQueues = new Map();

// Writes are queued per file so two users saving at the same time cannot
// overwrite each other's data.
function updateJson(file, mutate) {
  const previous = writeQueues.get(file) ?? Promise.resolve();

  const next = previous.then(async () => {
    const data = await readJson(file);
    const result = mutate(data);
    await fs.writeFile(file, JSON.stringify(data, null, 2));
    return result;
  });

  writeQueues.set(file, next.catch(() => {}));
  return next;
}

// Express 4 does not catch rejected promises, so every handler goes through this.
const route = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res)).catch(next);
};

async function userExists(userId) {
  const users = await readJson(FILES.users);
  return users.some((user) => user.id === userId);
}

function sanitizePreferences(input) {
  return {
    sortBy: SORT_MODES.includes(input?.sortBy)
      ? input.sortBy
      : DEFAULT_PREFERENCES.sortBy,
  };
}

app.get(
  '/places',
  route(async (req, res) => {
    const places = await readJson(FILES.places);
    res.json({ places });
  })
);

app.get(
  '/users',
  route(async (req, res) => {
    const users = await readJson(FILES.users);
    res.json({ users });
  })
);

app.post(
  '/users',
  route(async (req, res) => {
    const name =
      typeof req.body?.name === 'string' ? req.body.name.trim() : '';

    if (!name || name.length > MAX_NAME_LENGTH) {
      return res.status(400).json({
        message: `El nombre es obligatorio y debe tener como máximo ${MAX_NAME_LENGTH} caracteres.`,
      });
    }

    const user = await updateJson(FILES.users, (users) => {
      const alreadyExists = users.some(
        (existing) => existing.name.toLowerCase() === name.toLowerCase()
      );

      if (alreadyExists) return null;

      const created = { id: crypto.randomUUID(), name };
      users.push(created);
      return created;
    });

    if (!user) {
      return res.status(409).json({ message: 'Ese nombre ya existe.' });
    }

    res.status(201).json({ message: 'Usuario creado.', user });
  })
);

app.delete(
  '/users/:userId',
  route(async (req, res) => {
    const { userId } = req.params;

    const removed = await updateJson(FILES.users, (users) => {
      const index = users.findIndex((user) => user.id === userId);

      if (index === -1) return false;

      users.splice(index, 1);
      return true;
    });

    if (!removed) {
      return res.status(404).json({ message: 'No se encontró el usuario.' });
    }

    await updateJson(FILES.userPlaces, (userPlaces) => {
      delete userPlaces[userId];
    });

    await updateJson(FILES.preferences, (preferences) => {
      delete preferences[userId];
    });

    res.json({ message: 'Usuario y sus datos eliminados.' });
  })
);

app.get(
  '/user-places/:userId',
  route(async (req, res) => {
    const { userId } = req.params;

    if (!(await userExists(userId))) {
      return res.status(404).json({ message: 'No se encontró el usuario.' });
    }

    const userPlaces = await readJson(FILES.userPlaces);
    res.json({ places: userPlaces[userId] ?? [] });
  })
);

app.put(
  '/user-places/:userId',
  route(async (req, res) => {
    const { userId } = req.params;
    const { places } = req.body ?? {};

    if (!Array.isArray(places)) {
      return res.status(400).json({ message: 'Los lugares deben ser una lista.' });
    }

    if (!(await userExists(userId))) {
      return res.status(404).json({ message: 'No se encontró el usuario.' });
    }

    await updateJson(FILES.userPlaces, (userPlaces) => {
      userPlaces[userId] = places;
    });

    res.json({ message: 'Lugares del usuario actualizados.' });
  })
);

app.get(
  '/preferences/:userId',
  route(async (req, res) => {
    const { userId } = req.params;

    if (!(await userExists(userId))) {
      return res.status(404).json({ message: 'No se encontró el usuario.' });
    }

    const preferences = await readJson(FILES.preferences);
    res.json({ preferences: sanitizePreferences(preferences[userId]) });
  })
);

app.put(
  '/preferences/:userId',
  route(async (req, res) => {
    const { userId } = req.params;

    if (!(await userExists(userId))) {
      return res.status(404).json({ message: 'No se encontró el usuario.' });
    }

    const preferences = sanitizePreferences(req.body);

    await updateJson(FILES.preferences, (stored) => {
      stored[userId] = preferences;
    });

    res.json({ message: 'Preferencias actualizadas.', preferences });
  })
);

app.use((req, res) => {
  res.status(404).json({ message: '404 - No encontrado' });
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ message: 'Error inesperado del servidor.' });
});

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`API listening on port ${port}`);
});
