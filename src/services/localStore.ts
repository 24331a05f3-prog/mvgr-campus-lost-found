import { createSeedState, PortalDatabaseState } from '../data/seedData';
import {
  CategoryOption,
  Claim,
  DepartmentOffice,
  EmailOutboxEntry,
  MessageThread,
  ModerationReport,
  PortalConfig,
  PortalNotification,
  PortalStats,
  PortalUser,
  Post,
  PostType,
  ReportReason,
  ReturnLogEntry,
  StaffWhitelistEntry,
  ThreadMessage,
} from '../types/models';
import { assertCollegeEmail, inferNameFromEmail, normalizeEmail } from '../utils/domainAuth';
import { computeClaimSimilarity, computePostMatchScore } from '../utils/matching';
import { computeExpiryDate, daysUntil, isExpired } from '../utils/dateUtils';
import { isHighValueCategory } from '../config/portalDefaults';

const STORAGE_KEY = 'mvgr_lost_found_db_v1';
const SESSION_KEY = 'mvgr_lost_found_session_uid_v1';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export class LocalPortalStore {
  private state: PortalDatabaseState;

  constructor(initialState?: PortalDatabaseState) {
    if (initialState) {
      this.state = initialState;
    } else {
      this.state = this.loadFromStorage();
    }
  }

  private loadFromStorage(): PortalDatabaseState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as PortalDatabaseState;
      }
    } catch {
      // Fallback to fresh seed
    }
    const seeded = createSeedState();
    this.saveToStorage(seeded);
    return seeded;
  }

  private saveToStorage(nextState: PortalDatabaseState = this.state): void {
    this.state = nextState;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors in headless tests
    }
  }

  resetToSeed(): void {
    const seeded = createSeedState();
    this.saveToStorage(seeded);
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore
    }
  }

  getConfig(): PortalConfig {
    return this.state.config;
  }

  getCurrentSessionUser(): PortalUser | null {
    try {
      const currentUid = window.localStorage.getItem(SESSION_KEY);
      if (!currentUid) return null;
      return this.state.users[currentUid] || null;
    } catch {
      return null;
    }
  }

  setSessionUid(userId: string | null): void {
    try {
      if (userId) {
        window.localStorage.setItem(SESSION_KEY, userId);
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore
    }
  }

  listDemoAccounts(): PortalUser[] {
    return Object.values(this.state.users);
  }

  signInWithEmail(email: string, displayName?: string): PortalUser {
    const normalized = assertCollegeEmail(email, this.state.config.collegeDomain);
    const existing = Object.values(this.state.users).find(
      (u) => normalizeEmail(u.email) === normalized
    );

    const whitelisted = this.state.staffWhitelist[normalized];

    if (existing) {
      // Sync staff role if newly whitelisted or removed
      if (existing.role !== 'admin') {
        if (whitelisted) {
          existing.role = 'staff';
          existing.officeId = whitelisted.officeId;
          existing.officeName = whitelisted.officeName;
        } else if (existing.role === 'staff') {
          existing.role = 'student';
          existing.officeId = undefined;
          existing.officeName = undefined;
        }
      }
      this.saveToStorage();
      this.setSessionUid(existing.uid);
      return existing;
    }

    const newUser: PortalUser = {
      uid: uid('usr'),
      email: normalized,
      displayName: displayName?.trim() || inferNameFromEmail(normalized),
      role: whitelisted ? 'staff' : 'student',
      officeId: whitelisted?.officeId,
      officeName: whitelisted?.officeName,
      createdAt: new Date().toISOString(),
      dailyPostDate: new Date().toISOString().slice(0, 10),
      dailyPostCount: 0,
    };
    this.state.users[newUser.uid] = newUser;
    this.saveToStorage();
    this.setSessionUid(newUser.uid);
    return newUser;
  }

  signOut(): void {
    this.setSessionUid(null);
  }

  private queueEmail(
    toEmail: string,
    subject: string,
    html: string,
    text: string,
    eventType: string
  ): void {
    const entry: EmailOutboxEntry = {
      id: uid('mail'),
      toEmail,
      subject,
      html,
      text,
      eventType,
      sentAt: new Date().toISOString(),
      provider: 'local_demo',
    };
    this.state.emailOutbox.unshift(entry);
  }

  private pushNotification(
    userUid: string,
    type: PortalNotification['type'],
    title: string,
    body: string,
    link: string
  ): void {
    this.state.notifications.unshift({
      id: uid('notif'),
      userUid,
      type,
      title,
      body,
      link,
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  listPosts(filters?: {
    type?: PostType;
    includeInactive?: boolean;
    category?: string;
    location?: string;
    keyword?: string;
    dateFrom?: string;
    dateTo?: string;
    authorUid?: string;
  }): Post[] {
    return this.state.posts
      .filter((p) => {
        if (p.isRemoved) return false;
        if (filters?.type && p.type !== filters.type) return false;
        if (
          !filters?.includeInactive &&
          (p.status === 'returned' || p.status === 'expired')
        ) {
          return false;
        }
        if (filters?.authorUid && p.authorUid !== filters.authorUid) return false;
        if (filters?.category && filters.category !== 'all' && p.category !== filters.category) {
          return false;
        }
        if (filters?.location && filters.location !== 'all' && p.location !== filters.location) {
          return false;
        }
        if (filters?.dateFrom) {
          if (new Date(p.incidentAt) < new Date(filters.dateFrom)) return false;
        }
        if (filters?.dateTo) {
          const toEnd = new Date(filters.dateTo);
          toEnd.setHours(23, 59, 59, 999);
          if (new Date(p.incidentAt) > toEnd) return false;
        }
        if (filters?.keyword?.trim()) {
          const q = filters.keyword.trim().toLowerCase();
          const hay = `${p.title} ${p.description} ${p.location} ${p.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  getPostById(postId: string): Post | null {
    const found = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    return found ? { ...found } : null;
  }

  getHiddenDetail(postId: string, caller: PortalUser | null): string | null {
    if (!caller) return null;
    const post = this.getPostById(postId);
    if (!post) return null;
    const canView =
      caller.uid === post.authorUid ||
      caller.role === 'staff' ||
      caller.role === 'admin';
    if (!canView) return null;
    return this.state.secrets[postId]?.hiddenDetail || null;
  }

  createPost(
    caller: PortalUser,
    input: {
      type: PostType;
      title: string;
      category: string;
      description: string;
      location: string;
      incidentAt: string;
      photoUrl?: string;
      photoLabels?: string[];
      sharePhone: boolean;
      contactPhone?: string;
      hiddenDetail?: string;
      custodyType?: 'finder_keeps' | 'office';
      officeId?: string;
    }
  ): { post: Post; matchedCount: number } {
    assertCollegeEmail(caller.email, this.state.config.collegeDomain);

    // Rate limit check (10 posts per day)
    const today = new Date().toISOString().slice(0, 10);
    const userRecord = this.state.users[caller.uid] || caller;
    const countToday =
      userRecord.dailyPostDate === today ? userRecord.dailyPostCount || 0 : 0;
    if (countToday >= this.state.config.dailyPostLimit) {
      throw new Error(
        `Daily limit reached (${this.state.config.dailyPostLimit} posts per day). Please try again tomorrow.`
      );
    }

    if (input.type === 'found') {
      if (!input.hiddenDetail || input.hiddenDetail.trim().length < 4) {
        throw new Error('Please provide a hidden detail to verify the true owner.');
      }
      const highValue = isHighValueCategory(input.category, this.state.config.categories);
      if (highValue && input.custodyType !== 'office') {
        throw new Error(
          'High-value items (phone, wallet, ID card, laptop, keys) must be handed to a Department Office.'
        );
      }
      if (input.custodyType === 'office' && !input.officeId) {
        throw new Error('Please select which department office received the item.');
      }
    }

    const now = new Date().toISOString();
    const office = input.officeId
      ? this.state.config.offices.find((o) => o.id === input.officeId)
      : undefined;

    const newPostId = uid('post');
    const newPost: Post = {
      id: newPostId,
      type: input.type,
      title: input.title.trim(),
      category: input.category,
      description: input.description.trim(),
      location: input.location,
      incidentAt: input.incidentAt || now,
      photoUrl: input.photoUrl,
      photoLabels: input.photoLabels,
      status: 'open',
      statusHistory: [
        {
          status: 'open',
          at: now,
          byUid: caller.uid,
          byName: caller.displayName,
        },
      ],
      authorUid: caller.uid,
      authorName: caller.displayName,
      sharePhone: Boolean(input.sharePhone && input.contactPhone?.trim()),
      contactPhone:
        input.sharePhone && input.contactPhone?.trim()
          ? input.contactPhone.trim()
          : undefined,
      custodyType: input.type === 'found' ? input.custodyType : undefined,
      officeId: input.type === 'found' && input.custodyType === 'office' ? input.officeId : undefined,
      officeName:
        input.type === 'found' && input.custodyType === 'office' ? office?.name : undefined,
      officeConfirmed:
        input.type === 'found' && input.custodyType === 'office' ? false : undefined,
      expiresAt: computeExpiryDate(now, this.state.config.expiryDays),
      matchIds: [],
      matchScores: {},
      reportCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.state.posts.unshift(newPost);

    if (input.type === 'found' && input.hiddenDetail) {
      this.state.secrets[newPostId] = {
        postId: newPostId,
        ownerUid: caller.uid,
        hiddenDetail: input.hiddenDetail.trim(),
        createdAt: now,
      };
    }

    // Update daily post counter
    userRecord.dailyPostDate = today;
    userRecord.dailyPostCount = countToday + 1;
    this.state.users[caller.uid] = userRecord;

    // Bidirectional automatic matching
    const oppositeType: PostType = newPost.type === 'found' ? 'lost' : 'found';
    const candidates = this.state.posts.filter(
      (p) =>
        !p.isRemoved &&
        p.type === oppositeType &&
        (p.status === 'open' || p.status === 'matched')
    );

    const matchedIds: string[] = [];
    const matchScores: Record<string, number> = {};

    for (const cand of candidates) {
      const lost = newPost.type === 'lost' ? newPost : cand;
      const found = newPost.type === 'found' ? newPost : cand;
      const { score } = computePostMatchScore(lost, found);

      if (score >= this.state.config.matchThreshold) {
        matchedIds.push(cand.id);
        matchScores[cand.id] = score;

        cand.matchIds = Array.from(new Set([...cand.matchIds, newPost.id]));
        cand.matchScores = { ...(cand.matchScores || {}), [newPost.id]: score };
        if (cand.status === 'open') {
          cand.status = 'matched';
          cand.statusHistory.push({
            status: 'matched',
            at: now,
            note: `Auto-matched with "${newPost.title}" (${score}% match)`,
          });
        }
        cand.updatedAt = now;

        // Notify the lost-item owner
        const lostOwner = this.state.users[lost.authorUid];
        this.pushNotification(
          lost.authorUid,
          'possible_match',
          'A found item may be yours',
          `"${found.title}" (${score}% match) was reported near ${found.location}.`,
          `/posts/${found.id}`
        );
        if (lostOwner) {
          this.queueEmail(
            lostOwner.email,
            `MVGR Lost & Found: A found item may be yours (${found.title})`,
            `<p>Hello ${lostOwner.displayName},</p><p>A found item <strong>${found.title}</strong> (${score}% match) near ${found.location} may match your lost item "${lost.title}".</p><p>Open the portal to view it and submit your ownership verification.</p>`,
            `Hello ${lostOwner.displayName}, a found item "${found.title}" (${score}% match) may be yours.`,
            'possible_match'
          );
        }
      }
    }

    if (matchedIds.length > 0) {
      newPost.matchIds = matchedIds;
      newPost.matchScores = matchScores;
      newPost.status = 'matched';
      newPost.statusHistory.push({
        status: 'matched',
        at: now,
        note: `Auto-matched with ${matchedIds.length} report(s)`,
      });
    }

    this.saveToStorage();
    return { post: { ...newPost }, matchedCount: matchedIds.length };
  }

  updatePost(
    caller: PortalUser,
    postId: string,
    updates: Partial<
      Pick<
        Post,
        'title' | 'category' | 'description' | 'location' | 'incidentAt' | 'sharePhone' | 'contactPhone'
      >
    > & { hiddenDetail?: string }
  ): Post {
    const post = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    if (post.authorUid !== caller.uid && caller.role !== 'admin') {
      throw new Error('You can only edit your own posts.');
    }

    const now = new Date().toISOString();
    if (updates.title !== undefined) post.title = updates.title.trim();
    if (updates.category !== undefined) post.category = updates.category;
    if (updates.description !== undefined) post.description = updates.description.trim();
    if (updates.location !== undefined) post.location = updates.location;
    if (updates.incidentAt !== undefined) post.incidentAt = updates.incidentAt;
    if (updates.sharePhone !== undefined) {
      post.sharePhone = Boolean(updates.sharePhone && updates.contactPhone?.trim());
      post.contactPhone = post.sharePhone ? updates.contactPhone?.trim() : undefined;
    }
    if (updates.hiddenDetail && post.type === 'found') {
      this.state.secrets[postId] = {
        postId,
        ownerUid: post.authorUid,
        hiddenDetail: updates.hiddenDetail.trim(),
        createdAt: this.state.secrets[postId]?.createdAt || now,
      };
    }
    post.updatedAt = now;
    this.saveToStorage();
    return { ...post };
  }

  deletePost(caller: PortalUser, postId: string): void {
    const post = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    if (post.authorUid !== caller.uid && caller.role !== 'admin') {
      throw new Error('You can only delete your own posts.');
    }
    post.isRemoved = true;
    post.updatedAt = new Date().toISOString();
    this.saveToStorage();
  }

  markPostResolved(caller: PortalUser, postId: string, note?: string): Post {
    const post = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    if (post.authorUid !== caller.uid && caller.role !== 'admin' && caller.role !== 'staff') {
      throw new Error('Only the post owner or staff can mark this post resolved.');
    }
    const now = new Date().toISOString();
    post.status = 'returned';
    post.resolvedAt = now;
    post.updatedAt = now;
    post.statusHistory.push({
      status: 'returned',
      at: now,
      byUid: caller.uid,
      byName: caller.displayName,
      note: note || 'Marked as resolved by owner',
    });
    this.saveToStorage();
    return { ...post };
  }

  getPossibleMatchesForPost(postId: string): Array<{ post: Post; score: number; reasons: string[] }> {
    const post = this.getPostById(postId);
    if (!post) return [];
    const oppositeType: PostType = post.type === 'lost' ? 'found' : 'lost';
    const candidates = this.state.posts.filter(
      (p) => !p.isRemoved && p.type === oppositeType && p.status !== 'expired' && p.status !== 'returned'
    );

    const results: Array<{ post: Post; score: number; reasons: string[] }> = [];
    for (const cand of candidates) {
      const lost = post.type === 'lost' ? post : cand;
      const found = post.type === 'found' ? post : cand;
      const res = computePostMatchScore(lost, found);
      if (res.score >= this.state.config.matchThreshold) {
        results.push({ post: { ...cand }, score: res.score, reasons: res.reasons });
      }
    }
    return results.sort((a, b) => b.score - a.score);
  }

  // Claims & Verification
  getClaimAttemptsForUser(postId: string, uidValue: string): number {
    return this.state.claimAttempts[`${postId}_${uidValue}`]?.failedCount || 0;
  }

  listClaimsForPost(postId: string, caller: PortalUser): Claim[] {
    const post = this.getPostById(postId);
    if (!post) return [];
    return this.state.claims
      .filter((c) => {
        if (c.postId !== postId) return false;
        if (caller.role === 'admin' || caller.role === 'staff') return true;
        if (post.authorUid === caller.uid) return true;
        return c.claimantUid === caller.uid;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  listClaimsByUser(userUid: string): Claim[] {
    return this.state.claims
      .filter((c) => c.claimantUid === userUid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  submitClaim(
    caller: PortalUser,
    input: { postId: string; answerText: string; proofPhotoUrl?: string }
  ): Claim {
    const post = this.getPostById(input.postId);
    if (!post) throw new Error('Found item post not found.');
    if (post.type !== 'found') throw new Error('Claims can only be submitted on found items.');
    if (post.authorUid === caller.uid) {
      throw new Error('You cannot submit a claim on your own found report.');
    }
    if (post.status === 'returned' || post.status === 'expired') {
      throw new Error('This item is no longer open for claims.');
    }

    const attemptKey = `${post.id}_${caller.uid}`;
    const failedCount = this.state.claimAttempts[attemptKey]?.failedCount || 0;
    if (failedCount >= 3) {
      throw new Error(
        'Maximum of 3 failed claim attempts reached for this item to prevent guessing.'
      );
    }

    const hasPending = this.state.claims.some(
      (c) => c.postId === post.id && c.claimantUid === caller.uid && c.status === 'pending'
    );
    if (hasPending) {
      throw new Error('You already have a pending claim under review for this item.');
    }

    if (!input.answerText.trim() || input.answerText.trim().length < 3) {
      throw new Error('Please describe the hidden detail of the item.');
    }

    const hiddenDetail = this.state.secrets[post.id]?.hiddenDetail || '';
    const similarity = computeClaimSimilarity(hiddenDetail, input.answerText);
    const now = new Date().toISOString();

    const claim: Claim = {
      id: uid('claim'),
      postId: post.id,
      postTitle: post.title,
      postOwnerUid: post.authorUid,
      officeId: post.officeId,
      officeName: post.officeName,
      claimantUid: caller.uid,
      claimantName: caller.displayName,
      answerText: input.answerText.trim(),
      proofPhotoUrl: input.proofPhotoUrl,
      similarityScore: similarity.score,
      matchedKeywords: similarity.matchedKeywords,
      status: 'pending',
      attemptNumber: failedCount + 1,
      createdAt: now,
      updatedAt: now,
    };

    this.state.claims.unshift(claim);

    // Notify finder or office staff
    const targetUsers = new Set<string>([post.authorUid]);
    if (post.custodyType === 'office' && post.officeId) {
      Object.values(this.state.users)
        .filter((u) => u.role === 'staff' && u.officeId === post.officeId)
        .forEach((s) => targetUsers.add(s.uid));
    }

    for (const targetUid of targetUsers) {
      const u = this.state.users[targetUid];
      this.pushNotification(
        targetUid,
        'claim_received',
        'New ownership claim received',
        `${caller.displayName} claimed "${post.title}" (${similarity.score}% keyword match).`,
        post.custodyType === 'office' ? '/office' : `/posts/${post.id}`
      );
      if (u) {
        this.queueEmail(
          u.email,
          `Claim received for "${post.title}"`,
          `<p>Hello ${u.displayName},</p><p>${caller.displayName} submitted a claim for <strong>${post.title}</strong> (${similarity.score}% hidden-detail match). Review it in the portal.</p>`,
          `Claim received for "${post.title}" (${similarity.score}% match).`,
          'claim_received'
        );
      }
    }

    this.saveToStorage();
    return { ...claim };
  }

  reviewClaim(
    reviewer: PortalUser,
    claimId: string,
    decision: 'approved' | 'rejected',
    reviewNote?: string
  ): Claim {
    const claim = this.state.claims.find((c) => c.id === claimId);
    if (!claim) throw new Error('Claim not found.');
    const post = this.state.posts.find((p) => p.id === claim.postId);
    if (!post) throw new Error('Associated post not found.');

    const isStaffForOffice =
      reviewer.role === 'staff' && post.officeId && reviewer.officeId === post.officeId;
    const isOwner = post.authorUid === reviewer.uid && post.custodyType !== 'office';
    if (!isStaffForOffice && !isOwner && reviewer.role !== 'admin') {
      throw new Error('Only the assigned department office staff or finder can review this claim.');
    }

    const now = new Date().toISOString();
    claim.status = decision;
    claim.reviewedByUid = reviewer.uid;
    claim.reviewedByName = reviewer.displayName;
    claim.reviewNote = reviewNote?.trim();
    claim.updatedAt = now;

    const claimant = this.state.users[claim.claimantUid];

    if (decision === 'rejected') {
      const key = `${claim.postId}_${claim.claimantUid}`;
      const prev = this.state.claimAttempts[key]?.failedCount || 0;
      this.state.claimAttempts[key] = {
        postId: claim.postId,
        uid: claim.claimantUid,
        failedCount: prev + 1,
        lastAttemptAt: now,
      };

      this.pushNotification(
        claim.claimantUid,
        'claim_rejected',
        'Ownership claim not approved',
        `Your claim for "${post.title}" was rejected (${Math.max(0, 3 - (prev + 1))} attempts left).`,
        `/posts/${post.id}`
      );
      if (claimant) {
        this.queueEmail(
          claimant.email,
          `Update on your claim for "${post.title}"`,
          `<p>Hello ${claimant.displayName},</p><p>Your claim for <strong>${post.title}</strong> was not approved.${reviewNote ? ` Note: ${reviewNote}` : ''}</p>`,
          `Your claim for "${post.title}" was not approved.`,
          'claim_rejected'
        );
      }
    } else {
      const office = post.officeId
        ? this.state.config.offices.find((o) => o.id === post.officeId)
        : undefined;
      claim.pickupInstructions = office
        ? `Collect from ${office.name} (${office.building}), ${office.hours}. Bring your MVGR College ID card for verification.`
        : `Approved by finder (${post.authorName}). Use in-portal messages on the item page to coordinate pickup on campus and bring your MVGR College ID.`;

      if (post.status === 'open') {
        post.status = 'matched';
        post.statusHistory.push({
          status: 'matched',
          at: now,
          byUid: reviewer.uid,
          byName: reviewer.displayName,
          note: `Claim approved for ${claim.claimantName}`,
        });
      }

      this.pushNotification(
        claim.claimantUid,
        'claim_approved',
        'Claim approved! Pickup instructions ready',
        claim.pickupInstructions,
        `/posts/${post.id}`
      );
      if (claimant) {
        this.queueEmail(
          claimant.email,
          `Claim approved for "${post.title}" — Pickup Instructions`,
          `<p>Hello ${claimant.displayName},</p><p>Your ownership claim for <strong>${post.title}</strong> has been approved!</p><p><strong>Pickup Instructions:</strong> ${claim.pickupInstructions}</p>`,
          `Your claim for "${post.title}" was approved. ${claim.pickupInstructions}`,
          'claim_approved'
        );
      }
    }

    this.saveToStorage();
    return { ...claim };
  }

  // Department Office Desk Actions
  private assertStaffForOffice(staff: PortalUser, officeId?: string): string {
    if (staff.role !== 'staff' && staff.role !== 'admin') {
      throw new Error('Department Office access is restricted to approved staff.');
    }
    const targetOffice = officeId || staff.officeId;
    if (staff.role === 'staff' && staff.officeId !== targetOffice) {
      throw new Error('You can only manage items assigned to your department office.');
    }
    if (!targetOffice) throw new Error('No department office selected.');
    return targetOffice;
  }

  listOfficeIncoming(staff: PortalUser, officeIdOverride?: string): Post[] {
    const officeId = this.assertStaffForOffice(staff, officeIdOverride);
    return this.state.posts.filter(
      (p) =>
        !p.isRemoved &&
        p.type === 'found' &&
        p.custodyType === 'office' &&
        p.officeId === officeId &&
        p.officeConfirmed === false &&
        !p.officeRejected &&
        p.status !== 'expired' &&
        p.status !== 'returned'
    );
  }

  listOfficeHeld(staff: PortalUser, officeIdOverride?: string): Post[] {
    const officeId = this.assertStaffForOffice(staff, officeIdOverride);
    return this.state.posts.filter(
      (p) =>
        !p.isRemoved &&
        p.type === 'found' &&
        p.custodyType === 'office' &&
        p.officeId === officeId &&
        p.officeConfirmed === true &&
        p.status !== 'returned' &&
        p.status !== 'expired'
    );
  }

  listOfficeExpiredTransfer(staff: PortalUser, officeIdOverride?: string): Post[] {
    const officeId = this.assertStaffForOffice(staff, officeIdOverride);
    return this.state.posts.filter(
      (p) =>
        !p.isRemoved &&
        p.type === 'found' &&
        p.custodyType === 'office' &&
        p.officeId === officeId &&
        p.status === 'expired'
    );
  }

  listOfficePendingClaims(staff: PortalUser, officeIdOverride?: string): Claim[] {
    const officeId = this.assertStaffForOffice(staff, officeIdOverride);
    return this.state.claims
      .filter((c) => {
        const post = this.getPostById(c.postId);
        return (
          post &&
          post.officeId === officeId &&
          post.status !== 'returned' &&
          (c.status === 'pending' || c.status === 'approved')
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  confirmOfficeReceipt(staff: PortalUser, postId: string): Post {
    const post = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    this.assertStaffForOffice(staff, post.officeId);

    const now = new Date().toISOString();
    post.officeConfirmed = true;
    post.status = 'handed_to_office';
    post.updatedAt = now;
    post.statusHistory.push({
      status: 'handed_to_office',
      at: now,
      byUid: staff.uid,
      byName: staff.displayName,
      note: `Physical item received at ${post.officeName}`,
    });

    const finder = this.state.users[post.authorUid];
    if (finder) {
      this.pushNotification(
        finder.uid,
        'handed_to_office',
        'Item confirmed by office',
        `${post.officeName} confirmed receiving "${post.title}".`,
        `/posts/${post.id}`
      );
      this.queueEmail(
        finder.email,
        `${post.officeName} received "${post.title}"`,
        `<p>Thank you! ${post.officeName} confirmed physical custody of <strong>${post.title}</strong>.</p>`,
        `${post.officeName} confirmed physical custody of "${post.title}".`,
        'handed_to_office'
      );
    }

    this.saveToStorage();
    return { ...post };
  }

  rejectOfficeReceipt(staff: PortalUser, postId: string, reason: string): Post {
    const post = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    this.assertStaffForOffice(staff, post.officeId);

    const now = new Date().toISOString();
    post.officeRejected = true;
    post.officeRejectionReason = reason.trim() || 'Item was not handed in to the office.';
    post.updatedAt = now;
    post.statusHistory.push({
      status: post.status,
      at: now,
      byUid: staff.uid,
      byName: staff.displayName,
      note: `Office receipt rejected: ${post.officeRejectionReason}`,
    });

    this.saveToStorage();
    return { ...post };
  }

  releaseItemToCollector(
    staff: PortalUser,
    input: {
      postId: string;
      collectorName: string;
      collectorRollNumber: string;
      releasedAt: string;
      note?: string;
      claimId?: string;
    }
  ): ReturnLogEntry {
    const post = this.state.posts.find((p) => p.id === input.postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    const officeId = this.assertStaffForOffice(staff, post.officeId);

    if (!input.collectorName.trim() || !input.collectorRollNumber.trim()) {
      throw new Error("Collector's name and Roll Number / College ID are mandatory.");
    }

    const now = new Date().toISOString();
    const logEntry: ReturnLogEntry = {
      id: uid('ret'),
      postId: post.id,
      postTitle: post.title,
      category: post.category,
      officeId,
      officeName: post.officeName || staff.officeName || 'Department Office',
      collectorName: input.collectorName.trim(),
      collectorRollNumber: input.collectorRollNumber.trim().toUpperCase(),
      releasedAt: input.releasedAt || now,
      releasedByUid: staff.uid,
      releasedByName: staff.displayName,
      note: input.note?.trim() || undefined,
      claimId: input.claimId,
      createdAt: now,
    };

    // Permanent immutable Return Log append
    this.state.returnLogs.unshift(logEntry);

    post.status = 'returned';
    post.resolvedAt = now;
    post.updatedAt = now;
    post.statusHistory.push({
      status: 'returned',
      at: now,
      byUid: staff.uid,
      byName: staff.displayName,
      note: `Released to ${logEntry.collectorName} (${logEntry.collectorRollNumber})`,
    });

    if (input.claimId) {
      const claim = this.state.claims.find((c) => c.id === input.claimId);
      if (claim) {
        claim.status = 'approved';
        claim.updatedAt = now;
        const claimant = this.state.users[claim.claimantUid];
        if (claimant) {
          this.pushNotification(
            claimant.uid,
            'item_returned',
            'Item released — Return logged',
            `"${post.title}" has been released to ${logEntry.collectorName} (${logEntry.collectorRollNumber}).`,
            `/posts/${post.id}`
          );
          this.queueEmail(
            claimant.email,
            `Item Returned: "${post.title}"`,
            `<p>Hello ${claimant.displayName},</p><p><strong>${post.title}</strong> has been officially released from ${logEntry.officeName} to ${logEntry.collectorName} (${logEntry.collectorRollNumber}).</p>`,
            `"${post.title}" was released from ${logEntry.officeName}.`,
            'item_returned'
          );
        }
      }
    }

    this.saveToStorage();
    return { ...logEntry };
  }

  markCentralOfficeMoved(staff: PortalUser, postId: string): Post {
    const post = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    this.assertStaffForOffice(staff, post.officeId);
    const now = new Date().toISOString();
    post.centralOfficeMovedAt = now;
    post.officeTransferFlag = false;
    post.officeId = 'central_office';
    post.officeName = 'Central Student Affairs Office';
    post.updatedAt = now;
    post.statusHistory.push({
      status: 'expired',
      at: now,
      byUid: staff.uid,
      byName: staff.displayName,
      note: 'Transferred to Central Student Affairs Office',
    });
    this.saveToStorage();
    return { ...post };
  }

  listReturnLogs(officeId?: string): ReturnLogEntry[] {
    return this.state.returnLogs
      .filter((r) => !officeId || officeId === 'all' || r.officeId === officeId)
      .sort((a, b) => new Date(b.releasedAt).getTime() - new Date(a.releasedAt).getTime());
  }

  // Expiry & 5-day reminder sweep
  runExpirySweep(nowMs: number = Date.now()): { expiredCount: number; remindersSent: number } {
    const nowIso = new Date(nowMs).toISOString();
    let expiredCount = 0;
    let remindersSent = 0;

    for (const post of this.state.posts) {
      if (post.isRemoved) continue;
      if (post.status === 'returned' || post.status === 'expired') continue;

      if (isExpired(post.expiresAt, nowMs)) {
        post.status = 'expired';
        post.updatedAt = nowIso;
        if (post.type === 'found' && post.custodyType === 'office') {
          post.officeTransferFlag = true;
        }
        post.statusHistory.push({
          status: 'expired',
          at: nowIso,
          note: `Auto-expired after ${this.state.config.expiryDays} days`,
        });
        expiredCount += 1;
      } else if (
        !post.reminderSentAt &&
        daysUntil(post.expiresAt, nowMs) <= this.state.config.reminderDaysBeforeExpiry
      ) {
        post.reminderSentAt = nowIso;
        remindersSent += 1;
        const owner = this.state.users[post.authorUid];
        this.pushNotification(
          post.authorUid,
          'expiry_reminder',
          `Post expires in ${Math.max(1, daysUntil(post.expiresAt, nowMs))} days`,
          `"${post.title}" will auto-expire soon unless resolved.`,
          `/posts/${post.id}`
        );
        if (owner) {
          this.queueEmail(
            owner.email,
            `Reminder: "${post.title}" expires in ${this.state.config.reminderDaysBeforeExpiry} days`,
            `<p>Hello ${owner.displayName},</p><p>Your ${post.type} post <strong>${post.title}</strong> will expire in ${Math.max(1, daysUntil(post.expiresAt, nowMs))} day(s).</p>`,
            `Reminder: "${post.title}" expires soon.`,
            'expiry_reminder'
          );
        }
      }
    }

    if (expiredCount > 0 || remindersSent > 0) {
      this.saveToStorage();
    }
    return { expiredCount, remindersSent };
  }

  // In-Portal Messaging (never exposes email/phone)
  listThreadsForUser(userUid: string): MessageThread[] {
    return this.state.threads
      .filter((t) => t.participants.includes(userUid))
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }

  listMessagesForThread(threadId: string, callerUid: string): ThreadMessage[] {
    const thread = this.state.threads.find((t) => t.id === threadId);
    if (!thread || !thread.participants.includes(callerUid)) return [];
    return this.state.messages
      .filter((m) => m.threadId === threadId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  sendMessageToPostOwner(
    sender: PortalUser,
    postId: string,
    body: string
  ): MessageThread {
    const post = this.getPostById(postId);
    if (!post) throw new Error('Post not found.');
    if (!body.trim()) throw new Error('Message cannot be empty.');
    if (post.authorUid === sender.uid) {
      throw new Error('You cannot message yourself on your own post.');
    }

    const now = new Date().toISOString();
    let thread = this.state.threads.find(
      (t) =>
        t.postId === postId &&
        t.participants.includes(sender.uid) &&
        t.participants.includes(post.authorUid)
    );

    if (!thread) {
      thread = {
        id: uid('thread'),
        postId,
        postTitle: post.title,
        participants: [sender.uid, post.authorUid],
        participantNames: {
          [sender.uid]: sender.displayName,
          [post.authorUid]: post.authorName,
        },
        lastMessage: body.trim(),
        lastMessageAt: now,
        createdAt: now,
      };
      this.state.threads.unshift(thread);
    } else {
      thread.lastMessage = body.trim();
      thread.lastMessageAt = now;
    }

    this.state.messages.push({
      id: uid('msg'),
      threadId: thread.id,
      senderUid: sender.uid,
      senderName: sender.displayName,
      body: body.trim(),
      createdAt: now,
    });

    const recipient = this.state.users[post.authorUid];
    this.pushNotification(
      post.authorUid,
      'message_received',
      `New message about "${post.title}"`,
      `${sender.displayName}: ${body.trim().slice(0, 90)}`,
      `/messages?thread=${thread.id}`
    );
    if (recipient) {
      this.queueEmail(
        recipient.email,
        `New portal message about "${post.title}"`,
        `<p>Hello ${recipient.displayName},</p><p><strong>${sender.displayName}</strong> sent you an in-portal message regarding <strong>${post.title}</strong>:</p><blockquote>${body.trim()}</blockquote>`,
        `${sender.displayName} sent you a message about "${post.title}": ${body.trim()}`,
        'message_received'
      );
    }

    this.saveToStorage();
    return { ...thread };
  }

  replyToThread(sender: PortalUser, threadId: string, body: string): ThreadMessage {
    const thread = this.state.threads.find((t) => t.id === threadId);
    if (!thread) throw new Error('Thread not found.');
    if (!thread.participants.includes(sender.uid)) {
      throw new Error('Unauthorized access to thread.');
    }
    if (!body.trim()) throw new Error('Message cannot be empty.');

    const now = new Date().toISOString();
    const msg: ThreadMessage = {
      id: uid('msg'),
      threadId,
      senderUid: sender.uid,
      senderName: sender.displayName,
      body: body.trim(),
      createdAt: now,
    };
    this.state.messages.push(msg);
    thread.lastMessage = body.trim();
    thread.lastMessageAt = now;
    this.saveToStorage();
    return msg;
  }

  // Notifications & Outbox
  listNotificationsForUser(userUid: string): PortalNotification[] {
    return this.state.notifications
      .filter((n) => n.userUid === userUid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  markNotificationRead(userUid: string, notifId: string): void {
    const n = this.state.notifications.find((item) => item.id === notifId && item.userUid === userUid);
    if (n) {
      n.read = true;
      this.saveToStorage();
    }
  }

  markAllNotificationsRead(userUid: string): void {
    this.state.notifications
      .filter((item) => item.userUid === userUid)
      .forEach((item) => {
        item.read = true;
      });
    this.saveToStorage();
  }

  listEmailOutbox(): EmailOutboxEntry[] {
    return [...this.state.emailOutbox];
  }

  // Safety & Moderation
  reportPost(
    caller: PortalUser,
    postId: string,
    reason: ReportReason,
    details?: string
  ): ModerationReport {
    const post = this.state.posts.find((p) => p.id === postId && !p.isRemoved);
    if (!post) throw new Error('Post not found.');
    const rep: ModerationReport = {
      id: uid('rep'),
      postId: post.id,
      postTitle: post.title,
      postType: post.type,
      reporterUid: caller.uid,
      reporterName: caller.displayName,
      reason,
      details: details?.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    post.reportCount = (post.reportCount || 0) + 1;
    this.state.moderationReports.unshift(rep);
    this.saveToStorage();
    return rep;
  }

  // Admin Panel
  private assertAdmin(caller: PortalUser): void {
    if (caller.role !== 'admin') {
      throw new Error('Admin privileges required.');
    }
  }

  listStaffWhitelist(): StaffWhitelistEntry[] {
    return Object.values(this.state.staffWhitelist);
  }

  addOrUpdateStaffWhitelist(
    admin: PortalUser,
    entry: { email: string; name: string; officeId: string }
  ): StaffWhitelistEntry {
    this.assertAdmin(admin);
    const emailLower = assertCollegeEmail(entry.email, this.state.config.collegeDomain);
    const office = this.state.config.offices.find((o) => o.id === entry.officeId);
    if (!office) throw new Error('Invalid department office.');

    const record: StaffWhitelistEntry = {
      email: emailLower,
      name: entry.name.trim() || inferNameFromEmail(emailLower),
      officeId: office.id,
      officeName: office.name,
      addedBy: admin.email,
      createdAt: new Date().toISOString(),
    };
    this.state.staffWhitelist[emailLower] = record;

    // Update existing user if already registered
    const user = Object.values(this.state.users).find(
      (u) => normalizeEmail(u.email) === emailLower
    );
    if (user && user.role !== 'admin') {
      user.role = 'staff';
      user.officeId = office.id;
      user.officeName = office.name;
    }

    this.saveToStorage();
    return record;
  }

  removeStaffWhitelist(admin: PortalUser, email: string): void {
    this.assertAdmin(admin);
    const emailLower = normalizeEmail(email);
    delete this.state.staffWhitelist[emailLower];
    const user = Object.values(this.state.users).find(
      (u) => normalizeEmail(u.email) === emailLower
    );
    if (user && user.role === 'staff') {
      user.role = 'student';
      user.officeId = undefined;
      user.officeName = undefined;
    }
    this.saveToStorage();
  }

  updatePortalTaxonomy(
    admin: PortalUser,
    updates: {
      categories?: CategoryOption[];
      locations?: string[];
      offices?: DepartmentOffice[];
      expiryDays?: number;
      reminderDaysBeforeExpiry?: number;
    }
  ): PortalConfig {
    this.assertAdmin(admin);
    this.state.config = {
      ...this.state.config,
      ...(updates.categories ? { categories: updates.categories } : {}),
      ...(updates.locations ? { locations: updates.locations } : {}),
      ...(updates.offices ? { offices: updates.offices } : {}),
      ...(updates.expiryDays ? { expiryDays: updates.expiryDays } : {}),
      ...(updates.reminderDaysBeforeExpiry
        ? { reminderDaysBeforeExpiry: updates.reminderDaysBeforeExpiry }
        : {}),
    };
    this.saveToStorage();
    return this.state.config;
  }

  listModerationReports(admin: PortalUser): ModerationReport[] {
    this.assertAdmin(admin);
    return [...this.state.moderationReports].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  resolveModerationReport(
    admin: PortalUser,
    reportId: string,
    action: 'dismiss' | 'remove_post'
  ): void {
    this.assertAdmin(admin);
    const rep = this.state.moderationReports.find((r) => r.id === reportId);
    if (!rep) throw new Error('Report not found.');
    const now = new Date().toISOString();
    rep.status = action === 'remove_post' ? 'removed' : 'dismissed';
    rep.reviewedByUid = admin.uid;
    rep.reviewedAt = now;

    if (action === 'remove_post') {
      const post = this.state.posts.find((p) => p.id === rep.postId);
      if (post) {
        post.isRemoved = true;
        post.updatedAt = now;
      }
    }
    this.saveToStorage();
  }

  computeStats(): PortalStats {
    const active = this.state.posts.filter((p) => !p.isRemoved);
    const returned = active.filter((p) => p.status === 'returned' && p.resolvedAt);
    let avgHoursToReturn: number | null = null;
    if (returned.length > 0) {
      const totalHours = returned.reduce((acc, p) => {
        const diff =
          (new Date(p.resolvedAt!).getTime() - new Date(p.createdAt).getTime()) /
          (1000 * 60 * 60);
        return acc + Math.max(0, diff);
      }, 0);
      avgHoursToReturn = Math.round((totalHours / returned.length) * 10) / 10;
    }

    const byDepartment = this.state.config.offices.map((office) => {
      const officePosts = active.filter(
        (p) => p.type === 'found' && p.custodyType === 'office' && p.officeId === office.id
      );
      return {
        officeId: office.id,
        officeName: office.name,
        held: officePosts.filter(
          (p) => p.officeConfirmed && p.status !== 'returned' && p.status !== 'expired'
        ).length,
        incoming: officePosts.filter(
          (p) => !p.officeConfirmed && !p.officeRejected && p.status !== 'expired'
        ).length,
        returned: this.state.returnLogs.filter((l) => l.officeId === office.id).length,
        expiredFlagged: officePosts.filter((p) => p.status === 'expired').length,
      };
    });

    return {
      totalPosts: active.length,
      lostPosts: active.filter((p) => p.type === 'lost').length,
      foundPosts: active.filter((p) => p.type === 'found').length,
      openPosts: active.filter((p) => p.status === 'open').length,
      matchedPosts: active.filter((p) => p.status === 'matched').length,
      returnedPosts: active.filter((p) => p.status === 'returned').length,
      expiredPosts: active.filter((p) => p.status === 'expired').length,
      avgHoursToReturn,
      byDepartment,
    };
  }
}

export const localStore = new LocalPortalStore();
