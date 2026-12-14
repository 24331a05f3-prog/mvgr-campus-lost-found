/**
 * Seed script for Firebase Firestore (Emulator or Live Project).
 * Usage:
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_PROJECT_ID=mvgr-lost-found npm run seed
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createSeedState } from '../src/data/seedData';

const projectId = process.env.FIREBASE_PROJECT_ID || 'mvgr-lost-found';

initializeApp({
  projectId,
  credential: process.env.FIRESTORE_EMULATOR_HOST ? undefined : applicationDefault(),
});

const db = getFirestore();

async function runSeed() {
  const seed = createSeedState();

  console.log(`Seeding Firestore project "${projectId}"...`);

  await db.collection('config').doc('portal').set(seed.config);

  for (const [uid, user] of Object.entries(seed.users)) {
    await db.collection('users').doc(uid).set(user);
  }

  for (const [emailLower, staff] of Object.entries(seed.staffWhitelist)) {
    await db.collection('staffWhitelist').doc(emailLower).set(staff);
  }

  for (const post of seed.posts) {
    await db.collection('posts').doc(post.id).set(post);
    const secret = seed.secrets[post.id];
    if (secret) {
      await db
        .collection('posts')
        .doc(post.id)
        .collection('secrets')
        .doc('hidden')
        .set(secret);
    }
  }

  for (const claim of seed.claims) {
    await db.collection('claims').doc(claim.id).set(claim);
  }

  for (const log of seed.returnLogs) {
    await db.collection('returnLogs').doc(log.id).set(log);
  }

  for (const rep of seed.moderationReports) {
    await db.collection('moderationReports').doc(rep.id).set(rep);
  }

  for (const notif of seed.notifications) {
    await db.collection('notifications').doc(notif.id).set(notif);
  }

  console.log(
    `Seed complete: ${Object.keys(seed.users).length} users, ${seed.posts.length} posts, ${seed.claims.length} claims, ${seed.returnLogs.length} return logs.`
  );
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
