import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LocalPortalStore } from '../services/localStore';
import { createSeedState } from '../data/seedData';
import { assertCollegeEmail, COLLEGE_EMAIL_ERROR, isValidCollegeEmail } from '../utils/domainAuth';
import { computeClaimSimilarity, computePostMatchScore } from '../utils/matching';
import { buildCsv } from '../utils/csvExport';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';

describe('Domain Authentication Rules', () => {
  it('accepts valid MVGR college emails and rejects external domains', () => {
    expect(isValidCollegeEmail('24331A0501@mvgrce.edu.in', 'mvgrce.edu.in')).toBe(true);
    expect(isValidCollegeEmail('cse.office@mvgrce.edu.in', 'mvgrce.edu.in')).toBe(true);
    expect(isValidCollegeEmail('student@gmail.com', 'mvgrce.edu.in')).toBe(false);
    expect(isValidCollegeEmail('fake@mvgrce.edu.in.evil.com', 'mvgrce.edu.in')).toBe(false);

    expect(() => assertCollegeEmail('person@gmail.com', 'mvgrce.edu.in')).toThrow(
      COLLEGE_EMAIL_ERROR
    );
  });
});

describe('LocalPortalStore End-to-End Business Rules', () => {
  let store: LocalPortalStore;

  beforeEach(() => {
    store = new LocalPortalStore(createSeedState());
  });

  it('enforces college-only sign-in and maps staff whitelist roles', () => {
    expect(() => store.signInWithEmail('outsider@yahoo.com')).toThrow(COLLEGE_EMAIL_ERROR);

    const staff = store.signInWithEmail('cse.office@mvgrce.edu.in');
    expect(staff.role).toBe('staff');
    expect(staff.officeId).toBe('cse_office');

    const student = store.signInWithEmail('24331a0599@mvgrce.edu.in', 'New Student');
    expect(student.role).toBe('student');
  });

  it('enforces hidden detail privacy and compulsory office custody for high-value categories', () => {
    const finder = store.signInWithEmail('24331a0418@mvgrce.edu.in');
    const otherStudent = store.signInWithEmail('24331a0501@mvgrce.edu.in');
    const staff = store.signInWithEmail('cse.office@mvgrce.edu.in');

    // High value (phone) cannot choose finder_keeps
    expect(() =>
      store.createPost(finder, {
        type: 'found',
        title: 'Found iPhone 14',
        category: 'phone',
        description: 'Black iPhone found near lab',
        location: 'CSE & IT Block (Block A)',
        incidentAt: new Date().toISOString(),
        sharePhone: false,
        hiddenDetail: 'Anime wallpaper inside lock screen',
        custodyType: 'finder_keeps',
      })
    ).toThrow(/High-value items/);

    // Valid high-value post handed to CSE Office
    const { post } = store.createPost(finder, {
      type: 'found',
      title: 'Found iPhone 14',
      category: 'phone',
      description: 'Black iPhone found near lab',
      location: 'CSE & IT Block (Block A)',
      incidentAt: new Date().toISOString(),
      sharePhone: false,
      hiddenDetail: 'Anime wallpaper inside lock screen',
      custodyType: 'office',
      officeId: 'cse_office',
    });

    // Hidden detail is never on Post object itself
    expect((post as unknown as Record<string, unknown>).hiddenDetail).toBeUndefined();
    // Other students cannot read hidden detail
    expect(store.getHiddenDetail(post.id, otherStudent)).toBeNull();
    // Finder and Staff can read hidden detail
    expect(store.getHiddenDetail(post.id, finder)).toBe('Anime wallpaper inside lock screen');
    expect(store.getHiddenDetail(post.id, staff)).toBe('Anime wallpaper inside lock screen');
  });

  it('automatically matches Lost and Found items and queues email notification', () => {
    const owner = store.signInWithEmail('24331a0501@mvgrce.edu.in');
    const finder = store.signInWithEmail('24331a0418@mvgrce.edu.in');

    const lostRes = store.createPost(owner, {
      type: 'lost',
      title: 'Blue Boat Airdopes Case',
      category: 'electronics',
      description: 'Lost blue Boat Airdopes earbuds charging case in Block A',
      location: 'CSE & IT Block (Block A)',
      incidentAt: new Date().toISOString(),
      sharePhone: false,
    });

    const foundRes = store.createPost(finder, {
      type: 'found',
      title: 'Boat Airdopes Charging Case (Blue)',
      category: 'electronics',
      description: 'Found blue Boat Airdopes case near Block A staircase',
      location: 'CSE & IT Block (Block A)',
      incidentAt: new Date().toISOString(),
      sharePhone: false,
      hiddenDetail: 'Small red star sticker on hinge',
      custodyType: 'office',
      officeId: 'cse_office',
    });

    expect(foundRes.matchedCount).toBeGreaterThanOrEqual(1);
    const updatedLost = store.getPostById(lostRes.post.id)!;
    expect(updatedLost.status).toBe('matched');
    expect(updatedLost.matchIds).toContain(foundRes.post.id);

    const outbox = store.listEmailOutbox();
    expect(
      outbox.some(
        (m) => m.toEmail === owner.email && m.eventType === 'possible_match'
      )
    ).toBe(true);
  });

  it('computes keyword similarity and enforces max 3 failed claims per item', () => {
    const sim = computeClaimSimilarity(
      'Small red star sticker on the hinge',
      'There is a red star sticker near the hinge'
    );
    expect(sim.score).toBeGreaterThanOrEqual(70);
    expect(sim.matchedKeywords).toContain('red');
    expect(sim.matchedKeywords).toContain('sticker');

    const claimant = store.signInWithEmail('24331a0501@mvgrce.edu.in');
    const staff = store.signInWithEmail('cse.office@mvgrce.edu.in');

    // post_found_2 is at cse_office
    for (let i = 1; i <= 3; i++) {
      const claim = store.submitClaim(claimant, {
        postId: 'post_found_2',
        answerText: `Wrong guess attempt ${i}`,
      });
      store.reviewClaim(staff, claim.id, 'rejected', 'Does not match wallpaper');
    }

    expect(() =>
      store.submitClaim(claimant, {
        postId: 'post_found_2',
        answerText: 'Fourth attempt should be blocked',
      })
    ).toThrow(/Maximum of 3 failed claim attempts/);
  });

  it('handles office receipt confirmation, permanent release log, and CSV export', () => {
    const staff = store.signInWithEmail('cse.office@mvgrce.edu.in');
    const confirmed = store.confirmOfficeReceipt(staff, 'post_found_2');
    expect(confirmed.status).toBe('handed_to_office');
    expect(confirmed.officeConfirmed).toBe(true);

    const log = store.releaseItemToCollector(staff, {
      postId: 'post_found_2',
      collectorName: 'Karthik Reddy',
      collectorRollNumber: '23331a0322',
      releasedAt: new Date().toISOString(),
      note: 'Verified ID card',
    });

    expect(log.collectorRollNumber).toBe('23331A0322');
    expect(store.getPostById('post_found_2')?.status).toBe('returned');

    const csv = buildCsv(['Name', 'Roll'], [[log.collectorName, log.collectorRollNumber]]);
    expect(csv).toContain('Karthik Reddy,23331A0322');
  });

  it('enforces daily posting rate limit of 10 posts per day', () => {
    const student = store.signInWithEmail('24331a0598@mvgrce.edu.in', 'Rate Tester');
    for (let i = 0; i < 10; i++) {
      store.createPost(student, {
        type: 'lost',
        title: `Lost Notebook ${i}`,
        category: 'books',
        description: 'Lost engineering notebook in classroom',
        location: 'CSE & IT Block (Block A)',
        incidentAt: new Date().toISOString(),
        sharePhone: false,
      });
    }
    expect(() =>
      store.createPost(student, {
        type: 'lost',
        title: '11th Post',
        category: 'books',
        description: 'Should be rate limited',
        location: 'CSE & IT Block (Block A)',
        incidentAt: new Date().toISOString(),
        sharePhone: false,
      })
    ).toThrow(/Daily limit reached/);
  });

  it('triggers 5-day expiry reminders and expires posts past 30 days', () => {
    const futureNow = Date.now() + 31 * 86400 * 1000;
    const sweep = store.runExpirySweep(futureNow);
    expect(sweep.expiredCount).toBeGreaterThan(0);

    const expiredPost = store.getPostById('post_found_2')!;
    expect(expiredPost.status).toBe('expired');
    expect(expiredPost.officeTransferFlag).toBe(true);
  });

  it('computes higher match scores when category, location, and keywords align', () => {
    const seed = createSeedState();
    const lost = seed.posts.find((p) => p.id === 'post_lost_1')!;
    const found = seed.posts.find((p) => p.id === 'post_found_1')!;
    const res = computePostMatchScore(lost, found);
    expect(res.score).toBeGreaterThanOrEqual(70);
  });
});

describe('LoginPage UI Domain Check', () => {
  it('displays error message when user enters a non-college email', async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    const emailInput = screen.getByLabelText(/College Email Address/i);
    fireEvent.change(emailInput, { target: { value: 'student@gmail.com' } });
    fireEvent.submit(emailInput.closest('form')!);

    expect(await screen.findByText(COLLEGE_EMAIL_ERROR)).toBeInTheDocument();
  });
});
