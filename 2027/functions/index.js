import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { onRequest } from 'firebase-functions/v2/https';
import { DB_URL, makeHandler } from './core.js';

initializeApp({ databaseURL: DB_URL });

export const festa = onRequest({ region: 'europe-west1', maxInstances: 5 }, makeHandler({ db: getDatabase() }));
