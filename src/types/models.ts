export type UserRole = 'student' | 'staff' | 'admin';

export type PostType = 'lost' | 'found';

export type PostStatus =
  | 'open'
  | 'matched'
  | 'handed_to_office'
  | 'returned'
  | 'expired';

export type CustodyType = 'finder_keeps' | 'office';

export type ClaimStatus = 'pending' | 'approved' | 'rejected';

export type ReportReason = 'fake' | 'spam' | 'inappropriate';

export interface StatusTimelineEvent {
  status: PostStatus;
  at: string; // ISO timestamp
  byUid?: string;
  byName?: string;
  note?: string;
}

export interface DepartmentOffice {
  id: string;
  name: string;
  building: string;
  hours: string;
}

export interface CategoryOption {
  id: string;
  label: string;
  highValue: boolean;
}

export interface StaffWhitelistEntry {
  email: string; // lowercase college email
  name: string;
  officeId: string;
  officeName: string;
  addedBy: string;
  createdAt: string;
}

export interface PortalUser {
  uid: string;
  email: string;
  displayName: string;
  rollNumber?: string;
  department?: string;
  role: UserRole;
  officeId?: string;
  officeName?: string;
  createdAt: string;
  dailyPostDate?: string; // YYYY-MM-DD
  dailyPostCount?: number;
}

export interface Post {
  id: string;
  type: PostType;
  title: string;
  category: string;
  description: string;
  location: string;
  incidentAt: string; // ISO timestamp
  photoUrl?: string;
  photoLabels?: string[];
  status: PostStatus;
  statusHistory: StatusTimelineEvent[];
  authorUid: string;
  authorName: string;
  // Contact privacy: email is NEVER included on public post documents
  sharePhone: boolean;
  contactPhone?: string;
  // Found-specific fields
  custodyType?: CustodyType;
  officeId?: string;
  officeName?: string;
  officeConfirmed?: boolean;
  officeRejected?: boolean;
  officeRejectionReason?: string;
  officeTransferFlag?: boolean; // Set when expired found item needs move to central office
  centralOfficeMovedAt?: string;
  // Lifecycle & matching
  expiresAt: string;
  reminderSentAt?: string;
  matchIds: string[];
  matchScores?: Record<string, number>;
  reportCount: number;
  isRemoved?: boolean;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PostSecret {
  postId: string;
  ownerUid: string;
  hiddenDetail: string;
  createdAt: string;
}

export interface Claim {
  id: string;
  postId: string;
  postTitle: string;
  postOwnerUid: string;
  officeId?: string;
  officeName?: string;
  claimantUid: string;
  claimantName: string;
  answerText: string;
  proofPhotoUrl?: string;
  similarityScore: number; // 0-100
  matchedKeywords: string[];
  status: ClaimStatus;
  attemptNumber: number; // 1..3
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNote?: string;
  pickupInstructions?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimAttemptTracker {
  postId: string;
  uid: string;
  failedCount: number;
  lastAttemptAt: string;
}

export interface MessageThread {
  id: string;
  postId: string;
  postTitle: string;
  participants: string[];
  participantNames: Record<string, string>;
  lastMessage: string;
  lastMessageAt: string;
  createdAt: string;
}

export interface ThreadMessage {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface ReturnLogEntry {
  id: string;
  postId: string;
  postTitle: string;
  category: string;
  officeId: string;
  officeName: string;
  collectorName: string;
  collectorRollNumber: string;
  releasedAt: string;
  releasedByUid: string;
  releasedByName: string;
  note?: string;
  claimId?: string;
  createdAt: string;
}

export interface ModerationReport {
  id: string;
  postId: string;
  postTitle: string;
  postType: PostType;
  reporterUid: string;
  reporterName: string;
  reason: ReportReason;
  details?: string;
  status: 'open' | 'dismissed' | 'removed';
  reviewedByUid?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface PortalNotification {
  id: string;
  userUid: string;
  type:
    | 'possible_match'
    | 'claim_received'
    | 'claim_approved'
    | 'claim_rejected'
    | 'handed_to_office'
    | 'item_returned'
    | 'expiry_reminder'
    | 'message_received';
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface EmailOutboxEntry {
  id: string;
  toEmail: string;
  subject: string;
  html: string;
  text: string;
  eventType: string;
  sentAt: string;
  provider: 'resend' | 'trigger_email' | 'local_demo';
}

export interface PortalConfig {
  collegeName: string;
  collegeDomain: string;
  expiryDays: number;
  reminderDaysBeforeExpiry: number;
  dailyPostLimit: number;
  matchThreshold: number;
  categories: CategoryOption[];
  locations: string[];
  offices: DepartmentOffice[];
}

export interface PortalStats {
  totalPosts: number;
  lostPosts: number;
  foundPosts: number;
  openPosts: number;
  matchedPosts: number;
  returnedPosts: number;
  expiredPosts: number;
  avgHoursToReturn: number | null;
  byDepartment: Array<{
    officeId: string;
    officeName: string;
    held: number;
    incoming: number;
    returned: number;
    expiredFlagged: number;
  }>;
}
