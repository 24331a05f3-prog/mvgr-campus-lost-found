import * as admin from 'firebase-admin';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { beforeUserCreated, beforeUserSignedIn } from 'firebase-functions/v2/identity';
import { Resend } from 'resend';

admin.initializeApp();
const db = admin.firestore();

const COLLEGE_DOMAIN = (process.env.COLLEGE_EMAIL_DOMAIN || 'mvgrce.edu.in').toLowerCase();
const EXPIRY_DAYS = Number(process.env.POST_EXPIRY_DAYS || 30);
const REMINDER_DAYS = Number(process.env.EXPIRY_REMINDER_DAYS || 5);
const DAILY_POST_LIMIT = Number(process.env.DAILY_POST_LIMIT || 10);
const MATCH_THRESHOLD = Number(process.env.MATCH_THRESHOLD || 35);
const PORTAL_BASE_URL = process.env.PORTAL_BASE_URL || 'http://localhost:5173';
const EMAIL_FROM = process.env.EMAIL_FROM || `MVGR Lost & Found <noreply@${COLLEGE_DOMAIN}>`;

const COLLEGE_EMAIL_ERROR = 'Please sign in with your college email.';

function isCollegeEmail(email?: string | null): boolean {
  if (!email) return false;
  const parts = email.trim().toLowerCase().split('@');
  return parts.length === 2 && parts[1] === COLLEGE_DOMAIN;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'are', 'were', 'it', 'its', 'my', 'this',
  'that', 'has', 'have', 'had', 'near', 'inside', 'around', 'lost', 'found',
]);

function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function computeClaimSimilarity(hiddenDetail: string, answerText: string) {
  const secretTokens = Array.from(new Set(tokenize(hiddenDetail)));
  const answerTokens = Array.from(new Set(tokenize(answerText)));
  if (!secretTokens.length || !answerTokens.length) {
    return { score: 0, matchedKeywords: [] as string[] };
  }
  const matchedKeywords: string[] = [];
  let hitWeight = 0;
  for (const s of secretTokens) {
    if (answerTokens.includes(s)) {
      matchedKeywords.push(s);
      hitWeight += 1;
    } else if (s.length >= 4 && answerTokens.some((a) => a.includes(s) || s.includes(a))) {
      matchedKeywords.push(s);
      hitWeight += 0.7;
    }
  }
  const recall = hitWeight / secretTokens.length;
  const precision = matchedKeywords.length / answerTokens.length;
  const score = Math.min(100, Math.round((recall * 0.75 + precision * 0.25) * 100));
  return { score, matchedKeywords };
}

function computePostMatchScore(lostPost: FirebaseFirestore.DocumentData, foundPost: FirebaseFirestore.DocumentData): number {
  let score = 0;
  if (lostPost.category === foundPost.category) {
    score += 35;
  }
  if (
    lostPost.location &&
    foundPost.location &&
    String(lostPost.location).toLowerCase() === String(foundPost.location).toLowerCase()
  ) {
    score += 20;
  }
  const lostTime = new Date(lostPost.incidentAt).getTime();
  const foundTime = new Date(foundPost.incidentAt).getTime();
  if (!Number.isNaN(lostTime) && !Number.isNaN(foundTime)) {
    const diffDays = Math.abs(foundTime - lostTime) / (1000 * 60 * 60 * 24);
    if (diffDays <= 1) score += 15;
    else if (diffDays <= 3) score += 10;
    else if (diffDays <= 7) score += 5;
  }
  const lostTokens = new Set(tokenize(`${lostPost.title} ${lostPost.description}`));
  const foundTokens = new Set(tokenize(`${foundPost.title} ${foundPost.description}`));
  if (lostTokens.size && foundTokens.size) {
    let overlap = 0;
    for (const t of lostTokens) {
      if (foundTokens.has(t)) overlap++;
    }
    const union = new Set([...lostTokens, ...foundTokens]).size;
    score += Math.min(30, Math.round((overlap / Math.max(1, union)) * 65));
  }
  if (Array.isArray(lostPost.photoLabels) && Array.isArray(foundPost.photoLabels)) {
    const set = new Set(lostPost.photoLabels.map((l: string) => l.toLowerCase()));
    const shared = foundPost.photoLabels.filter((l: string) => set.has(l.toLowerCase()));
    if (shared.length > 0) score += Math.min(10, shared.length * 5);
  }
  return Math.min(100, score);
}

async function sendPortalEmail(toEmail: string, subject: string, html: string, text: string) {
  // 1. Always write to /mail collection (compatible with Firebase Trigger Email extension)
  await db.collection('mail').add({
    to: [toEmail],
    message: { subject, html, text },
    createdAt: new Date().toISOString(),
  });

  // 2. If RESEND_API_KEY is configured, send directly via Resend
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from: EMAIL_FROM,
      to: [toEmail],
      subject,
      html,
      text,
    });
  }
}

async function getUserEmail(uid: string): Promise<string | null> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists ? (snap.data()?.email as string) || null : null;
}

// 1. Strict Auth Blocking Triggers (Server-Side Domain Enforcement)
export const enforceCollegeDomainOnCreate = beforeUserCreated((event) => {
  const email = event.data?.email;
  if (!isCollegeEmail(email)) {
    throw new HttpsError('permission-denied', COLLEGE_EMAIL_ERROR);
  }
});

export const enforceCollegeDomainOnSignIn = beforeUserSignedIn((event) => {
  const email = event.data?.email;
  if (!isCollegeEmail(email)) {
    throw new HttpsError('permission-denied', COLLEGE_EMAIL_ERROR);
  }
});

// 2. Post Creation Trigger: Rate-limit check + Automatic Bidirectional Matching + Email Alerts
export const onPostCreated = onDocumentCreated('posts/{postId}', async (event) => {
  const snap = event.data;
  if (!snap) return;
  const post = snap.data();
  const postId = event.params.postId;

  // Enforce daily posting rate limit
  const today = new Date().toISOString().slice(0, 10);
  const userRef = db.collection('users').doc(post.authorUid);
  const userSnap = await userRef.get();
  const userData = userSnap.data() || {};
  const countToday = userData.dailyPostDate === today ? (userData.dailyPostCount || 0) : 0;

  if (countToday >= DAILY_POST_LIMIT) {
    await snap.ref.update({ isRemoved: true, rateLimitExceeded: true });
    return;
  }

  await userRef.set(
    { dailyPostDate: today, dailyPostCount: countToday + 1 },
    { merge: true }
  );

  // Bidirectional automatic matching
  const targetType = post.type === 'found' ? 'lost' : 'found';
  const candidateSnap = await db
    .collection('posts')
    .where('type', '==', targetType)
    .where('status', 'in', ['open', 'matched'])
    .get();

  const matchedIds: string[] = [];
  const matchScores: Record<string, number> = {};

  for (const candDoc of candidateSnap.docs) {
    const cand = candDoc.data();
    if (cand.isRemoved) continue;
    const lost = post.type === 'lost' ? post : cand;
    const found = post.type === 'found' ? post : cand;
    const score = computePostMatchScore(lost, found);

    if (score >= MATCH_THRESHOLD) {
      matchedIds.push(candDoc.id);
      matchScores[candDoc.id] = score;

      // Update candidate post with reverse match link
      await candDoc.ref.update({
        matchIds: admin.firestore.FieldValue.arrayUnion(postId),
        [`matchScores.${postId}`]: score,
        status: cand.status === 'open' ? 'matched' : cand.status,
      });

      // Notify the lost-item owner
      const lostOwnerUid = lost.authorUid;
      const lostOwnerEmail = await getUserEmail(lostOwnerUid);
      const foundId = post.type === 'found' ? postId : candDoc.id;
      const link = `${PORTAL_BASE_URL}/posts/${foundId}`;

      await db.collection('notifications').add({
        userUid: lostOwnerUid,
        type: 'possible_match',
        title: 'A found item may be yours',
        body: `"${found.title}" (${score}% match) was reported near ${found.location}.`,
        link: `/posts/${foundId}`,
        read: false,
        createdAt: new Date().toISOString(),
      });

      if (lostOwnerEmail) {
        await sendPortalEmail(
          lostOwnerEmail,
          `MVGR Lost & Found: A found item may be yours (${found.title})`,
          `<p>Hello,</p><p>A newly reported found item <strong>${found.title}</strong> (${score}% match) matches your lost item report.</p><p><a href="${link}">View Found Item &amp; Submit Claim</a></p>`,
          `A found item may be yours: ${found.title} (${score}% match). View it here: ${link}`
        );
      }
    }
  }

  if (matchedIds.length > 0) {
    await snap.ref.update({
      matchIds: matchedIds,
      matchScores,
      status: 'matched',
      statusHistory: admin.firestore.FieldValue.arrayUnion({
        status: 'matched',
        at: new Date().toISOString(),
        note: `Auto-matched with ${matchedIds.length} item(s)`,
      }),
    });
  }
});

// 3. Submit Claim Callable: enforces 3 failed attempts limit + computes hidden detail similarity
export const submitClaim = onCall(async (request) => {
  if (!request.auth || !isCollegeEmail(request.auth.token.email)) {
    throw new HttpsError('permission-denied', COLLEGE_EMAIL_ERROR);
  }
  const { postId, answerText, proofPhotoUrl } = request.data as {
    postId: string;
    answerText: string;
    proofPhotoUrl?: string;
  };
  if (!postId || !answerText || answerText.trim().length < 3) {
    throw new HttpsError('invalid-argument', 'Please describe the hidden detail.');
  }

  const uid = request.auth.uid;
  const postRef = db.collection('posts').doc(postId);
  const postSnap = await postRef.get();
  if (!postSnap.exists) {
    throw new HttpsError('not-found', 'Found post not found.');
  }
  const post = postSnap.data()!;
  if (post.authorUid === uid) {
    throw new HttpsError('failed-precondition', 'You cannot claim your own post.');
  }

  const attemptRef = db.collection('claimAttempts').doc(`${postId}_${uid}`);
  const attemptSnap = await attemptRef.get();
  const failedCount = attemptSnap.exists ? (attemptSnap.data()?.failedCount || 0) : 0;
  if (failedCount >= 3) {
    throw new HttpsError(
      'resource-exhausted',
      'Maximum of 3 failed claim attempts reached for this item.'
    );
  }

  const secretSnap = await postRef.collection('secrets').doc('hidden').get();
  const hiddenDetail = secretSnap.exists ? (secretSnap.data()?.hiddenDetail || '') : '';
  const similarity = computeClaimSimilarity(hiddenDetail, answerText);

  const userSnap = await db.collection('users').doc(uid).get();
  const claimantName = userSnap.data()?.displayName || request.auth.token.email || 'Student';
  const now = new Date().toISOString();

  const claimRef = await db.collection('claims').add({
    postId,
    postTitle: post.title,
    postOwnerUid: post.authorUid,
    officeId: post.officeId || null,
    officeName: post.officeName || null,
    claimantUid: uid,
    claimantName,
    answerText: answerText.trim(),
    proofPhotoUrl: proofPhotoUrl || null,
    similarityScore: similarity.score,
    matchedKeywords: similarity.matchedKeywords,
    status: 'pending',
    attemptNumber: failedCount + 1,
    createdAt: now,
    updatedAt: now,
  });

  // Notify post owner (and office staff email if at office)
  const ownerEmail = await getUserEmail(post.authorUid);
  if (ownerEmail) {
    await sendPortalEmail(
      ownerEmail,
      `Claim received for "${post.title}"`,
      `<p>A student submitted a ownership claim (${similarity.score}% keyword match). Review it in the portal: ${PORTAL_BASE_URL}/posts/${postId}</p>`,
      `Claim received for ${post.title} (${similarity.score}% match).`
    );
  }

  return { claimId: claimRef.id, status: 'pending', attemptNumber: failedCount + 1 };
});

// 4. Daily Expiry & 5-day Reminder Job
export const processPostExpiry = onSchedule('every day 08:00', async () => {
  const now = new Date();
  const nowIso = now.toISOString();
  const reminderCutoff = new Date(now.getTime() + REMINDER_DAYS * 86400000).toISOString();

  const activeSnap = await db
    .collection('posts')
    .where('status', 'in', ['open', 'matched', 'handed_to_office'])
    .get();

  for (const docSnap of activeSnap.docs) {
    const post = docSnap.data();
    if (!post.expiresAt) continue;

    if (post.expiresAt <= nowIso) {
      await docSnap.ref.update({
        status: 'expired',
        officeTransferFlag: post.type === 'found' && post.custodyType === 'office',
        statusHistory: admin.firestore.FieldValue.arrayUnion({
          status: 'expired',
          at: nowIso,
          note: `Auto-expired after ${EXPIRY_DAYS} days`,
        }),
        updatedAt: nowIso,
      });
    } else if (!post.reminderSentAt && post.expiresAt <= reminderCutoff) {
      const email = await getUserEmail(post.authorUid);
      if (email) {
        await sendPortalEmail(
          email,
          `Reminder: Your post "${post.title}" expires in ${REMINDER_DAYS} days`,
          `<p>Your ${post.type} post <strong>${post.title}</strong> will expire soon. Mark it as resolved if recovered: ${PORTAL_BASE_URL}/posts/${docSnap.id}</p>`,
          `Your post "${post.title}" expires in ${REMINDER_DAYS} days.`
        );
      }
      await docSnap.ref.update({ reminderSentAt: nowIso });
    }
  }
});
