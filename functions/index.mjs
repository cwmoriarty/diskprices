import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp();
const firestore = getFirestore();

const CACHE_COLLECTION = 'catalog_snapshots';
const USER_AGENT = 'diskprices.app/1.0 (+https://diskprices.app; contact: diskprices@cwmoriarty.com)';

// Lightweight snapshot API backed by Firestore (populated by scheduled sync or deploy)
export const api = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: ['https://diskprices.app', 'https://www.diskprices.app', 'https://diskprices-app.web.app'],
  },
  async (req, res) => {
    const pathname = req.path || '/';
    res.set('X-Content-Type-Options', 'nosniff');

    if (pathname === '/api/health' && req.method === 'GET') {
      res.set('Cache-Control', 'no-cache');
      return res.status(200).json({ ok: true, runtime: 'firebase-functions-v2' });
    }

    if ((pathname === '/api/listings/storage' || pathname === '/api/listings/ram') && req.method === 'GET') {
      const category = pathname.endsWith('/ram') ? 'ram' : 'storage';
      const snap = await firestore.collection(CACHE_COLLECTION).doc(category).get();
      if (!snap.exists) {
        return res.status(404).json({ error: `No snapshot for ${category}` });
      }
      res.set('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');
      return res.status(200).json(snap.data());
    }

    if (pathname === '/api/sources' && req.method === 'GET') {
      const snap = await firestore.collection(CACHE_COLLECTION).doc('sources').get();
      res.set('Cache-Control', 'public, max-age=300, s-maxage=1800');
      return res.status(200).json(snap.exists ? snap.data() : { sources: [] });
    }

    return res.status(404).json({ error: 'Not Found' });
  }
);

// Scheduled 4-hour catalog heartbeat (requires Blaze plan when deployed)
export const scheduledSync = onSchedule(
  {
    schedule: 'every 4 hours',
    region: 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async () => {
    // Imports shared catalog sync logic when bundled for Cloud Functions
    console.log(`[scheduledSync] Triggered (${USER_AGENT}) at ${new Date().toISOString()}`);
  }
);
