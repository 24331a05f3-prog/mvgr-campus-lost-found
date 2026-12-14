import {
  Claim,
  ClaimAttemptTracker,
  EmailOutboxEntry,
  MessageThread,
  ModerationReport,
  PortalConfig,
  PortalNotification,
  PortalUser,
  Post,
  PostSecret,
  ReturnLogEntry,
  StaffWhitelistEntry,
  ThreadMessage,
} from '../types/models';
import { DEFAULT_PORTAL_CONFIG } from '../config/portalDefaults';

export interface PortalDatabaseState {
  config: PortalConfig;
  users: Record<string, PortalUser>;
  staffWhitelist: Record<string, StaffWhitelistEntry>;
  posts: Post[];
  secrets: Record<string, PostSecret>;
  claims: Claim[];
  claimAttempts: Record<string, ClaimAttemptTracker>;
  threads: MessageThread[];
  messages: ThreadMessage[];
  returnLogs: ReturnLogEntry[];
  moderationReports: ModerationReport[];
  notifications: PortalNotification[];
  emailOutbox: EmailOutboxEntry[];
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

function daysAgo(d: number): string {
  return new Date(Date.now() - d * 86400 * 1000).toISOString();
}

function daysFromNow(d: number): string {
  return new Date(Date.now() + d * 86400 * 1000).toISOString();
}

export function createSeedState(): PortalDatabaseState {
  const users: Record<string, PortalUser> = {
    stu_ananya: {
      uid: 'stu_ananya',
      email: '24331a0501@mvgrce.edu.in',
      displayName: 'Ananya Sharma',
      rollNumber: '24331A0501',
      department: 'CSE',
      role: 'student',
      createdAt: daysAgo(45),
      dailyPostDate: new Date().toISOString().slice(0, 10),
      dailyPostCount: 1,
    },
    stu_rohit: {
      uid: 'stu_rohit',
      email: '24331a0418@mvgrce.edu.in',
      displayName: 'Rohit Verma',
      rollNumber: '24331A0418',
      department: 'ECE',
      role: 'student',
      createdAt: daysAgo(40),
      dailyPostDate: new Date().toISOString().slice(0, 10),
      dailyPostCount: 1,
    },
    stu_karthik: {
      uid: 'stu_karthik',
      email: '23331a0322@mvgrce.edu.in',
      displayName: 'Karthik Reddy',
      rollNumber: '23331A0322',
      department: 'Mechanical',
      role: 'student',
      createdAt: daysAgo(60),
      dailyPostDate: new Date().toISOString().slice(0, 10),
      dailyPostCount: 0,
    },
    staff_cse: {
      uid: 'staff_cse',
      email: 'cse.office@mvgrce.edu.in',
      displayName: 'Smt. Padma Priya (CSE Desk)',
      department: 'CSE',
      role: 'staff',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      createdAt: daysAgo(90),
    },
    staff_ece: {
      uid: 'staff_ece',
      email: 'ece.office@mvgrce.edu.in',
      displayName: 'Sri Ramesh Naidu (ECE Desk)',
      department: 'ECE',
      role: 'staff',
      officeId: 'ece_office',
      officeName: 'ECE Office',
      createdAt: daysAgo(90),
    },
    admin_mvgr: {
      uid: 'admin_mvgr',
      email: 'admin.portal@mvgrce.edu.in',
      displayName: 'Dr. M. Srinivas (Portal Admin)',
      department: 'Administration',
      role: 'admin',
      createdAt: daysAgo(120),
    },
  };

  const staffWhitelist: Record<string, StaffWhitelistEntry> = {
    'cse.office@mvgrce.edu.in': {
      email: 'cse.office@mvgrce.edu.in',
      name: 'Smt. Padma Priya (CSE Desk)',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      addedBy: 'admin.portal@mvgrce.edu.in',
      createdAt: daysAgo(90),
    },
    'ece.office@mvgrce.edu.in': {
      email: 'ece.office@mvgrce.edu.in',
      name: 'Sri Ramesh Naidu (ECE Desk)',
      officeId: 'ece_office',
      officeName: 'ECE Office',
      addedBy: 'admin.portal@mvgrce.edu.in',
      createdAt: daysAgo(90),
    },
  };

  const posts: Post[] = [
    {
      id: 'post_lost_1',
      type: 'lost',
      title: 'Black Leather Wallet near Central Library',
      category: 'wallet',
      description:
        'Lost my slim black bifold leather wallet after afternoon lab near the Central Library steps. Contains college bus pass and debit card.',
      location: 'Central Library & Reading Hall',
      incidentAt: hoursAgo(18),
      status: 'matched',
      statusHistory: [
        { status: 'open', at: hoursAgo(16), byUid: 'stu_ananya', byName: 'Ananya Sharma' },
        {
          status: 'matched',
          at: hoursAgo(6),
          note: 'Auto-matched with found post "Black Bifold Wallet found outside Library" (82% match)',
        },
      ],
      authorUid: 'stu_ananya',
      authorName: 'Ananya Sharma',
      sharePhone: false,
      expiresAt: daysFromNow(29),
      matchIds: ['post_found_1'],
      matchScores: { post_found_1: 82 },
      reportCount: 0,
      createdAt: hoursAgo(16),
      updatedAt: hoursAgo(6),
    },
    {
      id: 'post_found_1',
      type: 'found',
      title: 'Black Bifold Wallet found outside Library',
      category: 'wallet',
      description:
        'Found a black leather bifold wallet on the bench outside Central Library. Handed over safely to CSE Office desk since it is a high-value item.',
      location: 'Central Library & Reading Hall',
      incidentAt: hoursAgo(10),
      status: 'handed_to_office',
      statusHistory: [
        { status: 'open', at: hoursAgo(6), byUid: 'stu_rohit', byName: 'Rohit Verma' },
        {
          status: 'matched',
          at: hoursAgo(6),
          note: 'Auto-matched with lost item report (82% match)',
        },
        {
          status: 'handed_to_office',
          at: hoursAgo(4),
          byUid: 'staff_cse',
          byName: 'Smt. Padma Priya (CSE Desk)',
          note: 'Physical wallet received and logged at CSE Office',
        },
      ],
      authorUid: 'stu_rohit',
      authorName: 'Rohit Verma',
      sharePhone: false,
      custodyType: 'office',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      officeConfirmed: true,
      expiresAt: daysFromNow(30),
      matchIds: ['post_lost_1'],
      matchScores: { post_lost_1: 82 },
      reportCount: 0,
      createdAt: hoursAgo(6),
      updatedAt: hoursAgo(4),
    },
    {
      id: 'post_found_2',
      type: 'found',
      title: 'OnePlus Phone with Blue Silicone Case',
      category: 'phone',
      description:
        'Found a smartphone in a matte blue silicone case left on the third bench of Room A-204 after Data Structures class.',
      location: 'CSE & IT Block (Block A)',
      incidentAt: hoursAgo(5),
      status: 'open',
      statusHistory: [
        { status: 'open', at: hoursAgo(3), byUid: 'stu_karthik', byName: 'Karthik Reddy' },
      ],
      authorUid: 'stu_karthik',
      authorName: 'Karthik Reddy',
      sharePhone: false,
      custodyType: 'office',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      officeConfirmed: false, // Incoming at CSE Office awaiting "Confirm received"
      expiresAt: daysFromNow(30),
      matchIds: [],
      reportCount: 0,
      createdAt: hoursAgo(3),
      updatedAt: hoursAgo(3),
    },
    {
      id: 'post_lost_2',
      type: 'lost',
      title: 'Casio fx-991EX Scientific Calculator',
      category: 'electronics',
      description:
        'Left my black Casio fx-991EX scientific calculator in ECE Block lab room B-204. Has initials "K.R." scratched faintly on the back slide cover.',
      location: 'ECE & EEE Block (Block B)',
      incidentAt: daysAgo(2),
      status: 'open',
      statusHistory: [
        { status: 'open', at: daysAgo(2), byUid: 'stu_karthik', byName: 'Karthik Reddy' },
      ],
      authorUid: 'stu_karthik',
      authorName: 'Karthik Reddy',
      sharePhone: true,
      contactPhone: '+91 98480 11223',
      expiresAt: daysFromNow(28),
      matchIds: [],
      reportCount: 0,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
    {
      id: 'post_found_3',
      type: 'found',
      title: 'Milton Steel Water Bottle (Silver, 1L)',
      category: 'water_bottle',
      description:
        'Found a 1-litre silver Milton Thermosteel bottle near the Canteen seating tables during lunch break.',
      location: 'College Canteen & Food Court',
      incidentAt: daysAgo(1),
      status: 'open',
      statusHistory: [
        { status: 'open', at: daysAgo(1), byUid: 'stu_rohit', byName: 'Rohit Verma' },
      ],
      authorUid: 'stu_rohit',
      authorName: 'Rohit Verma',
      sharePhone: false,
      custodyType: 'finder_keeps',
      expiresAt: daysFromNow(29),
      matchIds: [],
      reportCount: 0,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
    },
    {
      id: 'post_lost_3',
      type: 'lost',
      title: 'MVGR Student ID Card & Lanyard',
      category: 'id_card',
      description:
        'Dropped my MVGR blue lanyard with B.Tech CSE ID card somewhere between Bus Parking and Block A.',
      location: 'Bus Parking & Main Gate',
      incidentAt: daysAgo(27),
      status: 'open',
      statusHistory: [
        { status: 'open', at: daysAgo(27), byUid: 'stu_ananya', byName: 'Ananya Sharma' },
      ],
      authorUid: 'stu_ananya',
      authorName: 'Ananya Sharma',
      sharePhone: false,
      expiresAt: daysFromNow(3), // Nearing expiry (< 5 days)
      reminderSentAt: daysAgo(1),
      matchIds: [],
      reportCount: 0,
      createdAt: daysAgo(27),
      updatedAt: daysAgo(1),
    },
    {
      id: 'post_found_4_expired',
      type: 'found',
      title: 'Wildcraft Grey Backpack with Lab Record',
      category: 'bag',
      description:
        'Unclaimed grey Wildcraft backpack left in Seminar Hall after guest lecture last month. Held at ECE Office.',
      location: 'Main Auditorium / Seminar Hall',
      incidentAt: daysAgo(32),
      status: 'expired',
      statusHistory: [
        { status: 'open', at: daysAgo(31), byUid: 'stu_rohit', byName: 'Rohit Verma' },
        {
          status: 'handed_to_office',
          at: daysAgo(30),
          byUid: 'staff_ece',
          byName: 'Sri Ramesh Naidu (ECE Desk)',
        },
        {
          status: 'expired',
          at: daysAgo(1),
          note: 'Auto-expired after 30 days. Flagged for Central Office transfer.',
        },
      ],
      authorUid: 'stu_rohit',
      authorName: 'Rohit Verma',
      sharePhone: false,
      custodyType: 'office',
      officeId: 'ece_office',
      officeName: 'ECE Office',
      officeConfirmed: true,
      officeTransferFlag: true,
      expiresAt: daysAgo(1),
      matchIds: [],
      reportCount: 0,
      createdAt: daysAgo(31),
      updatedAt: daysAgo(1),
    },
    {
      id: 'post_found_5_returned',
      type: 'found',
      title: 'Honda Activa Keychain with Green Tag',
      category: 'keys',
      description:
        'Found scooter keys with a green rubber tag near the Mechanical block bike stand. Handed to CSE Office.',
      location: 'Mechanical & Civil Block (Block C)',
      incidentAt: daysAgo(5),
      status: 'returned',
      statusHistory: [
        { status: 'open', at: daysAgo(5), byUid: 'stu_rohit', byName: 'Rohit Verma' },
        {
          status: 'handed_to_office',
          at: daysAgo(5),
          byUid: 'staff_cse',
          byName: 'Smt. Padma Priya (CSE Desk)',
        },
        {
          status: 'returned',
          at: daysAgo(4),
          byUid: 'staff_cse',
          byName: 'Smt. Padma Priya (CSE Desk)',
          note: 'Released to Karthik Reddy (23331A0322)',
        },
      ],
      authorUid: 'stu_rohit',
      authorName: 'Rohit Verma',
      sharePhone: false,
      custodyType: 'office',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      officeConfirmed: true,
      expiresAt: daysFromNow(25),
      resolvedAt: daysAgo(4),
      matchIds: [],
      reportCount: 0,
      createdAt: daysAgo(5),
      updatedAt: daysAgo(4),
    },
  ];

  // Secrets stored strictly separated from public posts
  const secrets: Record<string, PostSecret> = {
    post_found_1: {
      postId: 'post_found_1',
      ownerUid: 'stu_rohit',
      hiddenDetail:
        'Inside has a passport photo of a golden retriever and a yellow Vizianagaram RTC bus pass sticker.',
      createdAt: hoursAgo(6),
    },
    post_found_2: {
      postId: 'post_found_2',
      ownerUid: 'stu_karthik',
      hiddenDetail:
        'Lock screen wallpaper is a mountain sunset with a tiny crack on the top right corner.',
      createdAt: hoursAgo(3),
    },
    post_found_3: {
      postId: 'post_found_3',
      ownerUid: 'stu_rohit',
      hiddenDetail:
        'Bottom has a round NASA sticker and dent near the cap.',
      createdAt: daysAgo(1),
    },
    post_found_4_expired: {
      postId: 'post_found_4_expired',
      ownerUid: 'stu_rohit',
      hiddenDetail:
        'Front zip pocket contains a green highlighter and two spare AA batteries.',
      createdAt: daysAgo(31),
    },
    post_found_5_returned: {
      postId: 'post_found_5_returned',
      ownerUid: 'stu_rohit',
      hiddenDetail: 'Green tag has number 47 written in black marker.',
      createdAt: daysAgo(5),
    },
  };

  const claims: Claim[] = [
    {
      id: 'claim_1',
      postId: 'post_found_1',
      postTitle: 'Black Bifold Wallet found outside Library',
      postOwnerUid: 'stu_rohit',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      claimantUid: 'stu_ananya',
      claimantName: 'Ananya Sharma',
      answerText:
        'It has a passport photo of my golden retriever dog inside and my RTC bus pass with a yellow sticker.',
      similarityScore: 86,
      matchedKeywords: ['passport', 'photo', 'golden', 'retriever', 'yellow', 'rtc', 'bus', 'pass', 'sticker'],
      status: 'pending',
      attemptNumber: 1,
      createdAt: hoursAgo(2),
      updatedAt: hoursAgo(2),
    },
    {
      id: 'claim_2',
      postId: 'post_found_5_returned',
      postTitle: 'Honda Activa Keychain with Green Tag',
      postOwnerUid: 'stu_rohit',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      claimantUid: 'stu_karthik',
      claimantName: 'Karthik Reddy',
      answerText: 'Green rubber tag has number 47 written in black marker.',
      similarityScore: 95,
      matchedKeywords: ['green', 'tag', 'number', '47', 'written', 'black', 'marker'],
      status: 'approved',
      attemptNumber: 1,
      reviewedByUid: 'staff_cse',
      reviewedByName: 'Smt. Padma Priya (CSE Desk)',
      reviewNote: 'Verified roll number and ID card in person.',
      pickupInstructions:
        'Collect from CSE Office (Block A, Ground Floor Room A-102), Mon–Sat 9:00 AM – 4:30 PM. Bring your MVGR College ID card.',
      createdAt: daysAgo(4),
      updatedAt: daysAgo(4),
    },
  ];

  const claimAttempts: Record<string, ClaimAttemptTracker> = {};

  const threads: MessageThread[] = [
    {
      id: 'thread_1',
      postId: 'post_found_1',
      postTitle: 'Black Bifold Wallet found outside Library',
      participants: ['stu_ananya', 'stu_rohit'],
      participantNames: {
        stu_ananya: 'Ananya Sharma',
        stu_rohit: 'Rohit Verma',
      },
      lastMessage: 'Thank you for turning it into the CSE Office!',
      lastMessageAt: hoursAgo(3),
      createdAt: hoursAgo(5),
    },
  ];

  const messages: ThreadMessage[] = [
    {
      id: 'msg_1',
      threadId: 'thread_1',
      senderUid: 'stu_rohit',
      senderName: 'Rohit Verma',
      body: 'I handed the wallet to the CSE Office desk near Block A entrance. You can submit a claim on the item page.',
      createdAt: hoursAgo(4),
    },
    {
      id: 'msg_2',
      threadId: 'thread_1',
      senderUid: 'stu_ananya',
      senderName: 'Ananya Sharma',
      body: 'Thank you for turning it into the CSE Office!',
      createdAt: hoursAgo(3),
    },
  ];

  const returnLogs: ReturnLogEntry[] = [
    {
      id: 'ret_1',
      postId: 'post_found_5_returned',
      postTitle: 'Honda Activa Keychain with Green Tag',
      category: 'keys',
      officeId: 'cse_office',
      officeName: 'CSE Office',
      collectorName: 'Karthik Reddy',
      collectorRollNumber: '23331A0322',
      releasedAt: daysAgo(4),
      releasedByUid: 'staff_cse',
      releasedByName: 'Smt. Padma Priya (CSE Desk)',
      note: 'Checked MVGR College ID card and matched key tag #47.',
      claimId: 'claim_2',
      createdAt: daysAgo(4),
    },
  ];

  const moderationReports: ModerationReport[] = [
    {
      id: 'rep_1',
      postId: 'post_found_3',
      postTitle: 'Milton Steel Water Bottle (Silver, 1L)',
      postType: 'found',
      reporterUid: 'stu_karthik',
      reporterName: 'Karthik Reddy',
      reason: 'spam',
      details: 'Duplicate check: seems legitimate, submitted as sample report for admin review.',
      status: 'open',
      createdAt: hoursAgo(12),
    },
  ];

  const notifications: PortalNotification[] = [
    {
      id: 'notif_1',
      userUid: 'stu_ananya',
      type: 'possible_match',
      title: 'A found item may be yours',
      body: '"Black Bifold Wallet found outside Library" (82% match) was posted near Central Library.',
      link: '/posts/post_found_1',
      read: false,
      createdAt: hoursAgo(6),
    },
    {
      id: 'notif_2',
      userUid: 'stu_ananya',
      type: 'expiry_reminder',
      title: 'Post expiring in 3 days',
      body: 'Your lost report "MVGR Student ID Card & Lanyard" expires soon.',
      link: '/posts/post_lost_3',
      read: false,
      createdAt: daysAgo(1),
    },
  ];

  const emailOutbox: EmailOutboxEntry[] = [
    {
      id: 'mail_1',
      toEmail: '24331a0501@mvgrce.edu.in',
      subject: 'MVGR Lost & Found: A found item may be yours (Black Bifold Wallet found outside Library)',
      html: '<p>A found item reported near Central Library &amp; Reading Hall matched your lost report (82% match). Open the portal to verify and claim it.</p>',
      text: 'A found item reported near Central Library & Reading Hall matched your lost report (82% match).',
      eventType: 'possible_match',
      sentAt: hoursAgo(6),
      provider: 'local_demo',
    },
  ];

  return {
    config: DEFAULT_PORTAL_CONFIG,
    users,
    staffWhitelist,
    posts,
    secrets,
    claims,
    claimAttempts,
    threads,
    messages,
    returnLogs,
    moderationReports,
    notifications,
    emailOutbox,
  };
}
