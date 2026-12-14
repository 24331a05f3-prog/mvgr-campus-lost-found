import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  orderBy,
  addDoc,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { getFirebaseServices, isDemoMode } from './firebaseClient';
import { localStore } from './localStore';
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
  ReportReason,
  ReturnLogEntry,
  StaffWhitelistEntry,
  ThreadMessage,
} from '../types/models';
import { assertCollegeEmail, COLLEGE_EMAIL_ERROR, inferNameFromEmail, normalizeEmail } from '../utils/domainAuth';
import { DEFAULT_PORTAL_CONFIG } from '../config/portalDefaults';
import { computeExpiryDate } from '../utils/dateUtils';
import { computePostMatchScore } from '../utils/matching';

/**
 * Unified service API supporting both Local Demo Mode (default for instant offline/browser demo)
 * and Live Firebase Mode (Auth + Firestore + Storage + Cloud Functions).
 */
export const portalService = {
  isDemoMode,

  async getConfig(): Promise<PortalConfig> {
    if (isDemoMode()) return localStore.getConfig();
    const { db } = getFirebaseServices();
    const snap = await getDoc(doc(db, 'config', 'portal'));
    return snap.exists() ? (snap.data() as PortalConfig) : DEFAULT_PORTAL_CONFIG;
  },

  async signInWithGoogle(): Promise<PortalUser> {
    if (isDemoMode()) {
      throw new Error('Use email sign-in or one-click demo accounts in Demo Mode.');
    }
    const { auth, db } = getFirebaseServices();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ hd: DEFAULT_PORTAL_CONFIG.collegeDomain });
    const cred = await signInWithPopup(auth, provider);
    const email = cred.user.email;
    if (!email) {
      await firebaseSignOut(auth);
      throw new Error(COLLEGE_EMAIL_ERROR);
    }
    try {
      assertCollegeEmail(email, DEFAULT_PORTAL_CONFIG.collegeDomain);
    } catch (err) {
      await firebaseSignOut(auth);
      throw err;
    }

    const emailLower = normalizeEmail(email);
    const staffSnap = await getDoc(doc(db, 'staffWhitelist', emailLower));
    const userRef = doc(db, 'users', cred.user.uid);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      return userSnap.data() as PortalUser;
    }

    const staffData = staffSnap.exists() ? (staffSnap.data() as StaffWhitelistEntry) : null;
    const profile: PortalUser = {
      uid: cred.user.uid,
      email: emailLower,
      displayName: cred.user.displayName || inferNameFromEmail(emailLower),
      role: staffData ? 'staff' : 'student',
      officeId: staffData?.officeId,
      officeName: staffData?.officeName,
      createdAt: new Date().toISOString(),
    };
    await setDoc(userRef, profile);
    return profile;
  },

  async sendEmailOtpLink(email: string): Promise<void> {
    const normalized = assertCollegeEmail(email, DEFAULT_PORTAL_CONFIG.collegeDomain);
    if (isDemoMode()) return;
    const { auth } = getFirebaseServices();
    await sendSignInLinkToEmail(auth, normalized, {
      url: `${window.location.origin}/login`,
      handleCodeInApp: true,
    });
    window.localStorage.setItem('mvgr_pending_email_link', normalized);
  },

  async completeEmailOtpLinkIfPresent(): Promise<PortalUser | null> {
    if (isDemoMode()) return null;
    const { auth, db } = getFirebaseServices();
    if (!isSignInWithEmailLink(auth, window.location.href)) return null;
    const storedEmail =
      window.localStorage.getItem('mvgr_pending_email_link') ||
      window.prompt('Confirm your college email address to complete sign-in:') ||
      '';
    const normalized = assertCollegeEmail(storedEmail, DEFAULT_PORTAL_CONFIG.collegeDomain);
    const cred = await signInWithEmailLink(auth, normalized, window.location.href);
    window.localStorage.removeItem('mvgr_pending_email_link');

    const userRef = doc(db, 'users', cred.user.uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) return userSnap.data() as PortalUser;

    const staffSnap = await getDoc(doc(db, 'staffWhitelist', normalized));
    const staffData = staffSnap.exists() ? (staffSnap.data() as StaffWhitelistEntry) : null;
    const profile: PortalUser = {
      uid: cred.user.uid,
      email: normalized,
      displayName: inferNameFromEmail(normalized),
      role: staffData ? 'staff' : 'student',
      officeId: staffData?.officeId,
      officeName: staffData?.officeName,
      createdAt: new Date().toISOString(),
    };
    await setDoc(userRef, profile);
    return profile;
  },

  async signInWithDemoEmail(email: string, displayName?: string): Promise<PortalUser> {
    return localStore.signInWithEmail(email, displayName);
  },

  async signOut(): Promise<void> {
    if (isDemoMode()) {
      localStore.signOut();
      return;
    }
    const { auth } = getFirebaseServices();
    await firebaseSignOut(auth);
  },

  async uploadPhoto(
    userUid: string,
    folder: 'posts' | 'claims',
    fileBlob: Blob,
    dataUrlFallback: string
  ): Promise<string> {
    if (isDemoMode()) {
      return dataUrlFallback;
    }
    const { storage } = getFirebaseServices();
    const path = `${folder}/${userUid}/${Date.now()}.jpg`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, fileBlob, { contentType: 'image/jpeg' });
    return getDownloadURL(storageRef);
  },

  async listPosts(filters?: Parameters<typeof localStore.listPosts>[0]): Promise<Post[]> {
    if (isDemoMode()) {
      localStore.runExpirySweep();
      return localStore.listPosts(filters);
    }
    const { db } = getFirebaseServices();
    const q = filters?.type
      ? query(
          collection(db, 'posts'),
          where('type', '==', filters.type),
          orderBy('createdAt', 'desc')
        )
      : query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => ({ ...(d.data() as Post), id: d.id }));
    return all.filter((p) => {
      if (p.isRemoved) return false;
      if (!filters?.includeInactive && (p.status === 'returned' || p.status === 'expired')) {
        return false;
      }
      if (filters?.authorUid && p.authorUid !== filters.authorUid) return false;
      if (filters?.category && filters.category !== 'all' && p.category !== filters.category) {
        return false;
      }
      if (filters?.location && filters.location !== 'all' && p.location !== filters.location) {
        return false;
      }
      if (filters?.keyword?.trim()) {
        const kw = filters.keyword.trim().toLowerCase();
        if (!`${p.title} ${p.description} ${p.location}`.toLowerCase().includes(kw)) {
          return false;
        }
      }
      return true;
    });
  },

  async getPostById(postId: string): Promise<Post | null> {
    if (isDemoMode()) return localStore.getPostById(postId);
    const { db } = getFirebaseServices();
    const snap = await getDoc(doc(db, 'posts', postId));
    return snap.exists() ? ({ ...(snap.data() as Post), id: snap.id }) : null;
  },

  async getHiddenDetail(postId: string, caller: PortalUser | null): Promise<string | null> {
    if (isDemoMode()) return localStore.getHiddenDetail(postId, caller);
    if (!caller) return null;
    try {
      const { db } = getFirebaseServices();
      const snap = await getDoc(doc(db, 'posts', postId, 'secrets', 'hidden'));
      return snap.exists() ? (snap.data().hiddenDetail as string) : null;
    } catch {
      return null;
    }
  },

  async createPost(
    caller: PortalUser,
    input: Parameters<typeof localStore.createPost>[1]
  ) {
    if (isDemoMode()) return localStore.createPost(caller, input);
    const { db } = getFirebaseServices();
    const now = new Date().toISOString();
    const office = input.officeId
      ? DEFAULT_PORTAL_CONFIG.offices.find((o) => o.id === input.officeId)
      : undefined;
    const postPayload = {
      type: input.type,
      title: input.title.trim(),
      category: input.category,
      description: input.description.trim(),
      location: input.location,
      incidentAt: input.incidentAt || now,
      photoUrl: input.photoUrl || null,
      photoLabels: input.photoLabels || [],
      status: 'open',
      statusHistory: [{ status: 'open', at: now, byUid: caller.uid, byName: caller.displayName }],
      authorUid: caller.uid,
      authorName: caller.displayName,
      sharePhone: Boolean(input.sharePhone && input.contactPhone?.trim()),
      contactPhone:
        input.sharePhone && input.contactPhone?.trim() ? input.contactPhone.trim() : null,
      custodyType: input.type === 'found' ? input.custodyType : null,
      officeId: input.type === 'found' && input.custodyType === 'office' ? input.officeId : null,
      officeName:
        input.type === 'found' && input.custodyType === 'office' ? office?.name || null : null,
      officeConfirmed:
        input.type === 'found' && input.custodyType === 'office' ? false : null,
      expiresAt: computeExpiryDate(now, DEFAULT_PORTAL_CONFIG.expiryDays),
      matchIds: [],
      reportCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    const docRef = await addDoc(collection(db, 'posts'), postPayload);
    if (input.type === 'found' && input.hiddenDetail) {
      await setDoc(doc(db, 'posts', docRef.id, 'secrets', 'hidden'), {
        ownerUid: caller.uid,
        hiddenDetail: input.hiddenDetail.trim(),
        createdAt: now,
      });
    }
    return { post: { ...(postPayload as unknown as Post), id: docRef.id }, matchedCount: 0 };
  },

  async updatePost(
    caller: PortalUser,
    postId: string,
    updates: Parameters<typeof localStore.updatePost>[2]
  ) {
    if (isDemoMode()) return localStore.updatePost(caller, postId, updates);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'posts', postId), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    return (await this.getPostById(postId))!;
  },

  async deletePost(caller: PortalUser, postId: string) {
    if (isDemoMode()) return localStore.deletePost(caller, postId);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'posts', postId), {
      isRemoved: true,
      updatedAt: new Date().toISOString(),
    });
  },

  async markPostResolved(caller: PortalUser, postId: string, note?: string) {
    if (isDemoMode()) return localStore.markPostResolved(caller, postId, note);
    const { db } = getFirebaseServices();
    const now = new Date().toISOString();
    await updateDoc(doc(db, 'posts', postId), {
      status: 'returned',
      resolvedAt: now,
      updatedAt: now,
    });
    return (await this.getPostById(postId))!;
  },

  async getPossibleMatchesForPost(postId: string) {
    if (isDemoMode()) return localStore.getPossibleMatchesForPost(postId);
    const post = await this.getPostById(postId);
    if (!post) return [];
    const opp = await this.listPosts({ type: post.type === 'lost' ? 'found' : 'lost' });
    return opp
      .map((cand) => {
        const lost = post.type === 'lost' ? post : cand;
        const found = post.type === 'found' ? post : cand;
        const res = computePostMatchScore(lost, found);
        return { post: cand, score: res.score, reasons: res.reasons };
      })
      .filter((r) => r.score >= DEFAULT_PORTAL_CONFIG.matchThreshold)
      .sort((a, b) => b.score - a.score);
  },

  async getClaimAttemptsForUser(postId: string, userUid: string): Promise<number> {
    if (isDemoMode()) return localStore.getClaimAttemptsForUser(postId, userUid);
    const { db } = getFirebaseServices();
    const snap = await getDoc(doc(db, 'claimAttempts', `${postId}_${userUid}`));
    return snap.exists() ? (snap.data().failedCount as number) || 0 : 0;
  },

  async listClaimsForPost(postId: string, caller: PortalUser): Promise<Claim[]> {
    if (isDemoMode()) return localStore.listClaimsForPost(postId, caller);
    const { db } = getFirebaseServices();
    const snap = await getDocs(query(collection(db, 'claims'), where('postId', '==', postId)));
    return snap.docs.map((d) => ({ ...(d.data() as Claim), id: d.id }));
  },

  async listClaimsByUser(userUid: string): Promise<Claim[]> {
    if (isDemoMode()) return localStore.listClaimsByUser(userUid);
    const { db } = getFirebaseServices();
    const snap = await getDocs(
      query(collection(db, 'claims'), where('claimantUid', '==', userUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as Claim), id: d.id }));
  },

  async submitClaim(
    caller: PortalUser,
    input: { postId: string; answerText: string; proofPhotoUrl?: string }
  ): Promise<Claim> {
    if (isDemoMode()) return localStore.submitClaim(caller, input);
    const { functions } = getFirebaseServices();
    const fn = httpsCallable(functions, 'submitClaim');
    const res = await fn(input);
    const data = res.data as { claimId: string };
    const claims = await this.listClaimsByUser(caller.uid);
    return claims.find((c) => c.id === data.claimId) || claims[0];
  },

  async reviewClaim(
    reviewer: PortalUser,
    claimId: string,
    decision: 'approved' | 'rejected',
    reviewNote?: string
  ): Promise<Claim> {
    if (isDemoMode()) return localStore.reviewClaim(reviewer, claimId, decision, reviewNote);
    const { db } = getFirebaseServices();
    const now = new Date().toISOString();
    await updateDoc(doc(db, 'claims', claimId), {
      status: decision,
      reviewedByUid: reviewer.uid,
      reviewedByName: reviewer.displayName,
      reviewNote: reviewNote || '',
      updatedAt: now,
    });
    const snap = await getDoc(doc(db, 'claims', claimId));
    return { ...(snap.data() as Claim), id: snap.id };
  },

  // Office Actions
  async listOfficeIncoming(staff: PortalUser, officeId?: string) {
    if (isDemoMode()) return localStore.listOfficeIncoming(staff, officeId);
    const all = await this.listPosts({ type: 'found', includeInactive: false });
    const targetOffice = officeId || staff.officeId;
    return all.filter(
      (p) =>
        p.custodyType === 'office' &&
        p.officeId === targetOffice &&
        p.officeConfirmed === false &&
        !p.officeRejected
    );
  },

  async listOfficeHeld(staff: PortalUser, officeId?: string) {
    if (isDemoMode()) return localStore.listOfficeHeld(staff, officeId);
    const all = await this.listPosts({ type: 'found', includeInactive: false });
    const targetOffice = officeId || staff.officeId;
    return all.filter(
      (p) =>
        p.custodyType === 'office' &&
        p.officeId === targetOffice &&
        p.officeConfirmed === true
    );
  },

  async listOfficeExpiredTransfer(staff: PortalUser, officeId?: string) {
    if (isDemoMode()) return localStore.listOfficeExpiredTransfer(staff, officeId);
    const all = await this.listPosts({ type: 'found', includeInactive: true });
    const targetOffice = officeId || staff.officeId;
    return all.filter((p) => p.officeId === targetOffice && p.status === 'expired');
  },

  async listOfficePendingClaims(staff: PortalUser, officeId?: string) {
    if (isDemoMode()) return localStore.listOfficePendingClaims(staff, officeId);
    const { db } = getFirebaseServices();
    const targetOffice = officeId || staff.officeId;
    const snap = await getDocs(
      query(collection(db, 'claims'), where('officeId', '==', targetOffice))
    );
    return snap.docs.map((d) => ({ ...(d.data() as Claim), id: d.id }));
  },

  async confirmOfficeReceipt(staff: PortalUser, postId: string) {
    if (isDemoMode()) return localStore.confirmOfficeReceipt(staff, postId);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'posts', postId), {
      officeConfirmed: true,
      status: 'handed_to_office',
      updatedAt: new Date().toISOString(),
    });
    return (await this.getPostById(postId))!;
  },

  async rejectOfficeReceipt(staff: PortalUser, postId: string, reason: string) {
    if (isDemoMode()) return localStore.rejectOfficeReceipt(staff, postId, reason);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'posts', postId), {
      officeRejected: true,
      officeRejectionReason: reason,
      updatedAt: new Date().toISOString(),
    });
    return (await this.getPostById(postId))!;
  },

  async releaseItemToCollector(
    staff: PortalUser,
    input: Parameters<typeof localStore.releaseItemToCollector>[1]
  ): Promise<ReturnLogEntry> {
    if (isDemoMode()) return localStore.releaseItemToCollector(staff, input);
    const { db } = getFirebaseServices();
    const post = await this.getPostById(input.postId);
    const now = new Date().toISOString();
    const entry = {
      postId: input.postId,
      postTitle: post?.title || 'Found Item',
      category: post?.category || 'other',
      officeId: post?.officeId || staff.officeId || 'central_office',
      officeName: post?.officeName || staff.officeName || 'Office',
      collectorName: input.collectorName.trim(),
      collectorRollNumber: input.collectorRollNumber.trim().toUpperCase(),
      releasedAt: input.releasedAt || now,
      releasedByUid: staff.uid,
      releasedByName: staff.displayName,
      note: input.note || null,
      claimId: input.claimId || null,
      createdAt: now,
    };
    const refDoc = await addDoc(collection(db, 'returnLogs'), entry);
    await updateDoc(doc(db, 'posts', input.postId), {
      status: 'returned',
      resolvedAt: now,
      updatedAt: now,
    });
    return { ...(entry as unknown as ReturnLogEntry), id: refDoc.id };
  },

  async markCentralOfficeMoved(staff: PortalUser, postId: string) {
    if (isDemoMode()) return localStore.markCentralOfficeMoved(staff, postId);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'posts', postId), {
      officeId: 'central_office',
      officeName: 'Central Student Affairs Office',
      officeTransferFlag: false,
      centralOfficeMovedAt: new Date().toISOString(),
    });
    return (await this.getPostById(postId))!;
  },

  async listReturnLogs(officeId?: string): Promise<ReturnLogEntry[]> {
    if (isDemoMode()) return localStore.listReturnLogs(officeId);
    const { db } = getFirebaseServices();
    const snap = await getDocs(
      query(collection(db, 'returnLogs'), orderBy('releasedAt', 'desc'))
    );
    const logs = snap.docs.map((d) => ({ ...(d.data() as ReturnLogEntry), id: d.id }));
    return officeId && officeId !== 'all' ? logs.filter((l) => l.officeId === officeId) : logs;
  },

  // Messaging & Notifications
  async listThreadsForUser(userUid: string): Promise<MessageThread[]> {
    if (isDemoMode()) return localStore.listThreadsForUser(userUid);
    const { db } = getFirebaseServices();
    const snap = await getDocs(
      query(
        collection(db, 'messageThreads'),
        where('participants', 'array-contains', userUid)
      )
    );
    return snap.docs.map((d) => ({ ...(d.data() as MessageThread), id: d.id }));
  },

  async listMessagesForThread(threadId: string, callerUid: string): Promise<ThreadMessage[]> {
    if (isDemoMode()) return localStore.listMessagesForThread(threadId, callerUid);
    const { db } = getFirebaseServices();
    const snap = await getDocs(
      query(collection(db, 'messageThreads', threadId, 'messages'), orderBy('createdAt', 'asc'))
    );
    return snap.docs.map((d) => ({ ...(d.data() as ThreadMessage), id: d.id }));
  },

  async sendMessageToPostOwner(sender: PortalUser, postId: string, body: string) {
    if (isDemoMode()) return localStore.sendMessageToPostOwner(sender, postId, body);
    const { db } = getFirebaseServices();
    const post = await this.getPostById(postId);
    if (!post) throw new Error('Post not found.');
    const now = new Date().toISOString();
    const threadRef = await addDoc(collection(db, 'messageThreads'), {
      postId,
      postTitle: post.title,
      participants: [sender.uid, post.authorUid],
      participantNames: { [sender.uid]: sender.displayName, [post.authorUid]: post.authorName },
      lastMessage: body.trim(),
      lastMessageAt: now,
      createdAt: now,
    });
    await addDoc(collection(db, 'messageThreads', threadRef.id, 'messages'), {
      threadId: threadRef.id,
      senderUid: sender.uid,
      senderName: sender.displayName,
      body: body.trim(),
      createdAt: now,
    });
    return {
      id: threadRef.id,
      postId,
      postTitle: post.title,
      participants: [sender.uid, post.authorUid],
      participantNames: { [sender.uid]: sender.displayName, [post.authorUid]: post.authorName },
      lastMessage: body.trim(),
      lastMessageAt: now,
      createdAt: now,
    };
  },

  async replyToThread(sender: PortalUser, threadId: string, body: string) {
    if (isDemoMode()) return localStore.replyToThread(sender, threadId, body);
    const { db } = getFirebaseServices();
    const now = new Date().toISOString();
    const msgRef = await addDoc(collection(db, 'messageThreads', threadId, 'messages'), {
      threadId,
      senderUid: sender.uid,
      senderName: sender.displayName,
      body: body.trim(),
      createdAt: now,
    });
    await updateDoc(doc(db, 'messageThreads', threadId), {
      lastMessage: body.trim(),
      lastMessageAt: now,
    });
    return {
      id: msgRef.id,
      threadId,
      senderUid: sender.uid,
      senderName: sender.displayName,
      body: body.trim(),
      createdAt: now,
    };
  },

  async listNotificationsForUser(userUid: string): Promise<PortalNotification[]> {
    if (isDemoMode()) return localStore.listNotificationsForUser(userUid);
    const { db } = getFirebaseServices();
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userUid', '==', userUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as PortalNotification), id: d.id }));
  },

  async markNotificationRead(userUid: string, notifId: string) {
    if (isDemoMode()) return localStore.markNotificationRead(userUid, notifId);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  },

  async markAllNotificationsRead(userUid: string) {
    if (isDemoMode()) return localStore.markAllNotificationsRead(userUid);
    const list = await this.listNotificationsForUser(userUid);
    const { db } = getFirebaseServices();
    await Promise.all(
      list.filter((n) => !n.read).map((n) => updateDoc(doc(db, 'notifications', n.id), { read: true }))
    );
  },

  async listEmailOutbox(): Promise<EmailOutboxEntry[]> {
    if (isDemoMode()) return localStore.listEmailOutbox();
    return [];
  },

  // Safety & Admin
  async reportPost(
    caller: PortalUser,
    postId: string,
    reason: ReportReason,
    details?: string
  ) {
    if (isDemoMode()) return localStore.reportPost(caller, postId, reason, details);
    const { db } = getFirebaseServices();
    const post = await this.getPostById(postId);
    const refDoc = await addDoc(collection(db, 'moderationReports'), {
      postId,
      postTitle: post?.title || 'Post',
      postType: post?.type || 'lost',
      reporterUid: caller.uid,
      reporterName: caller.displayName,
      reason,
      details: details || '',
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    return { id: refDoc.id } as ModerationReport;
  },

  async listStaffWhitelist(): Promise<StaffWhitelistEntry[]> {
    if (isDemoMode()) return localStore.listStaffWhitelist();
    const { db } = getFirebaseServices();
    const snap = await getDocs(collection(db, 'staffWhitelist'));
    return snap.docs.map((d) => d.data() as StaffWhitelistEntry);
  },

  async addOrUpdateStaffWhitelist(
    admin: PortalUser,
    entry: { email: string; name: string; officeId: string }
  ) {
    if (isDemoMode()) return localStore.addOrUpdateStaffWhitelist(admin, entry);
    const { db } = getFirebaseServices();
    const emailLower = normalizeEmail(entry.email);
    const office = DEFAULT_PORTAL_CONFIG.offices.find((o) => o.id === entry.officeId);
    const record: StaffWhitelistEntry = {
      email: emailLower,
      name: entry.name,
      officeId: entry.officeId,
      officeName: office?.name || entry.officeId,
      addedBy: admin.email,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'staffWhitelist', emailLower), record);
    return record;
  },

  async removeStaffWhitelist(admin: PortalUser, email: string) {
    if (isDemoMode()) return localStore.removeStaffWhitelist(admin, email);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'staffWhitelist', normalizeEmail(email)), { removed: true });
  },

  async updatePortalTaxonomy(
    admin: PortalUser,
    updates: {
      categories?: CategoryOption[];
      locations?: string[];
      offices?: DepartmentOffice[];
      expiryDays?: number;
      reminderDaysBeforeExpiry?: number;
    }
  ) {
    if (isDemoMode()) return localStore.updatePortalTaxonomy(admin, updates);
    const { db } = getFirebaseServices();
    const current = await this.getConfig();
    const next = { ...current, ...updates };
    await setDoc(doc(db, 'config', 'portal'), next);
    return next;
  },

  async listModerationReports(admin: PortalUser): Promise<ModerationReport[]> {
    if (isDemoMode()) return localStore.listModerationReports(admin);
    const { db } = getFirebaseServices();
    const snap = await getDocs(collection(db, 'moderationReports'));
    return snap.docs.map((d) => ({ ...(d.data() as ModerationReport), id: d.id }));
  },

  async resolveModerationReport(
    admin: PortalUser,
    reportId: string,
    action: 'dismiss' | 'remove_post'
  ) {
    if (isDemoMode()) return localStore.resolveModerationReport(admin, reportId, action);
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'moderationReports', reportId), {
      status: action === 'remove_post' ? 'removed' : 'dismissed',
      reviewedByUid: admin.uid,
      reviewedAt: new Date().toISOString(),
    });
  },

  async computeStats(): Promise<PortalStats> {
    if (isDemoMode()) return localStore.computeStats();
    const all = await this.listPosts({ includeInactive: true });
    const logs = await this.listReturnLogs();
    const cfg = await this.getConfig();
    return {
      totalPosts: all.length,
      lostPosts: all.filter((p) => p.type === 'lost').length,
      foundPosts: all.filter((p) => p.type === 'found').length,
      openPosts: all.filter((p) => p.status === 'open').length,
      matchedPosts: all.filter((p) => p.status === 'matched').length,
      returnedPosts: all.filter((p) => p.status === 'returned').length,
      expiredPosts: all.filter((p) => p.status === 'expired').length,
      avgHoursToReturn: null,
      byDepartment: cfg.offices.map((o) => ({
        officeId: o.id,
        officeName: o.name,
        held: all.filter((p) => p.officeId === o.id && p.officeConfirmed && p.status !== 'returned')
          .length,
        incoming: all.filter(
          (p) => p.officeId === o.id && !p.officeConfirmed && p.status !== 'expired'
        ).length,
        returned: logs.filter((l) => l.officeId === o.id).length,
        expiredFlagged: all.filter((p) => p.officeId === o.id && p.status === 'expired').length,
      })),
    };
  },
};
