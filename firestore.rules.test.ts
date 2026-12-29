/**
 * Firestore Security Rules Test Suite (for Firebase Emulator / @firebase/rules-unit-testing)
 *
 * Run locally with Java 11+ installed:
 *   npm i -D @firebase/rules-unit-testing vitest
 *   npx firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'learned-gauge-c4flp-test';

describe('VidyaGuide Firestore security rules', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: readFileSync('firestore.rules', 'utf8'),
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  const validProfile = (ownerId: string) => ({
    ownerId,
    student_id: `stu_${ownerId}`,
    name: 'Test Student',
    branch: 'Computer Science',
    year: '3rd Year',
    target_role: 'Full Stack',
    email: `${ownerId}@example.com`,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const validResume = (ownerId: string, id = 'res_1') => ({
    ownerId,
    id,
    student_id: `stu_${ownerId}`,
    file_name: 'resume.txt',
    raw_text: 'Sample resume text with JavaScript, React, Node.js, and SQL experience.',
    score: 72,
    extracted_json: { skills: [], projects: [], experience: [], education: [], email: '', profile_links: [] },
    analysis_json: { target_role: 'Full Stack', resume_score: 72, matched_skills: [], missing_skills: [], suggestions: [], roadmap: [] },
    breakdown: { total: 72 },
    verified_matches: [],
    dropped_claims: [],
    detailed_suggestions: [],
    follow_up_questions: [],
    follow_up_answers: { weekly_study_hours: '8' },
    weekly_study_hours: 8,
    career_recommendations: [],
    analyzed_at: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  async function seedUserA() {
    const dbA = testEnv.authenticatedContext('userA', { email: 'a@example.com', email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(dbA, 'users', 'userA'), validProfile('userA')));
    await assertSucceeds(setDoc(doc(dbA, 'users', 'userA', 'resumes', 'res_1'), validResume('userA')));
    await assertSucceeds(
      setDoc(doc(dbA, 'users', 'userA', 'roadmaps', 'rm_1'), {
        ownerId: 'userA',
        id: 'rm_1',
        student_id: 'stu_userA',
        week: 1,
        topic: 'React Basics',
        milestone: 'Build a counter',
        tasks: ['Read docs'],
        estimated_hours: 6,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      setDoc(doc(dbA, 'users', 'userA', 'resumes', 'res_1', 'jobMatches', 'jm_1'), {
        ownerId: 'userA',
        resume_id: 'res_1',
        job_title: 'Frontend Intern',
        job_description: 'React and TypeScript developer role',
        match_score: 80,
        proven_count: 4,
        total_skills: 5,
        required_proven: 3,
        required_total: 4,
        proven_skills: [],
        missing_skills: [],
        dropped_jd_claims: [],
        analyzed_at: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  }

  it('allows owner to read, list, update, and delete their own records', async () => {
    await seedUserA();
    const dbA = testEnv.authenticatedContext('userA', { email: 'a@example.com', email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(dbA, 'users', 'userA')));
    await assertSucceeds(getDocs(query(collection(dbA, 'users', 'userA', 'resumes'), where('ownerId', '==', 'userA'))));
    await assertSucceeds(updateDoc(doc(dbA, 'users', 'userA', 'roadmaps', 'rm_1'), { status: 'done', updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(doc(dbA, 'users', 'userA', 'resumes', 'res_1', 'jobMatches', 'jm_1')));
  });

  it('blocks user B from reading, listing, modifying, or deleting user A data', async () => {
    await seedUserA();
    const dbB = testEnv.authenticatedContext('userB', { email: 'b@example.com', email_verified: true }).firestore();
    await assertFails(getDoc(doc(dbB, 'users', 'userA')));
    await assertFails(getDocs(collection(dbB, 'users', 'userA', 'resumes')));
    await assertFails(setDoc(doc(dbB, 'users', 'userA', 'resumes', 'res_1', 'jobMatches', 'jm_2'), {
      ownerId: 'userB',
      resume_id: 'res_1',
      job_title: 'Hijack',
      job_description: 'Attempted cross-user write',
      match_score: 0,
      proven_count: 0,
      total_skills: 0,
      required_proven: 0,
      required_total: 0,
      proven_skills: [],
      missing_skills: [],
      dropped_jd_claims: [],
      analyzed_at: new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(dbB, 'users', 'userA', 'roadmaps', 'rm_1'), { status: 'done', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(dbB, 'users', 'userA', 'resumes', 'res_1', 'jobMatches', 'jm_1')));
    await assertFails(deleteDoc(doc(dbB, 'users', 'userA')));
  });

  it('blocks unauthenticated and unverified access', async () => {
    await seedUserA();
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const unverifiedDb = testEnv.authenticatedContext('userC', { email: 'c@example.com', email_verified: false }).firestore();
    await assertFails(getDoc(doc(guestDb, 'users', 'userA')));
    await assertFails(setDoc(doc(unverifiedDb, 'users', 'userC'), validProfile('userC')));
  });

  it('blocks identity spoofing, shadow fields, immutable tampering, bad IDs, and forged timestamps', async () => {
    await seedUserA();
    const dbA = testEnv.authenticatedContext('userA', { email: 'a@example.com', email_verified: true }).firestore();

    // Identity spoofing
    await assertFails(setDoc(doc(dbA, 'users', 'userA', 'roadmaps', 'rm_spoof'), {
      ownerId: 'userB',
      id: 'rm_spoof',
      student_id: 'stu_userA',
      week: 2,
      topic: 'Spoof',
      milestone: 'None',
      tasks: [],
      estimated_hours: 4,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));

    // Shadow field
    await assertFails(setDoc(doc(dbA, 'users', 'userA'), { ...validProfile('userA'), isAdmin: true }));

    // Immutable ownerId tampering
    await assertFails(updateDoc(doc(dbA, 'users', 'userA'), { ownerId: 'userB', updatedAt: serverTimestamp() }));

    // Forged timestamp
    await assertFails(setDoc(doc(dbA, 'users', 'userA', 'resumes', 'res_bad_ts'), {
      ...validResume('userA', 'res_bad_ts'),
      createdAt: new Date('2020-01-01'),
    }));

    // Invalid content size on mentor message
    await assertFails(setDoc(doc(dbA, 'users', 'userA', 'mentorMessages', 'm_big'), {
      ownerId: 'userA',
      id: 'm_big',
      student_id: 'stu_userA',
      role: 'student',
      content: 'x'.repeat(10001),
      created_at: new Date().toISOString(),
      createdAt: serverTimestamp(),
    }));
  });
});
