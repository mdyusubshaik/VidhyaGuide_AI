# VidyaGuide Firestore Security Spec (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every document stores an immutable `ownerId` equal to `request.auth.uid` and `userId`.
3. `createdAt` is immutable and must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and update.
4. No subcollection document (`resumes`, `jobMatches`, `lineHelps`, `quizResults`, `roadmaps`, `mentorMessages`, `interviewTurns`, `interviewSessions`) can be created without an existing parent `/users/{userId}` document (and resume sub-items require an existing parent resume doc).
5. Growing lists (`jobMatches`, `lineHelps`, `quizResults`, `roadmaps`, `mentorMessages`, `interviewTurns`, `interviewSessions`) are stored as separate documents in subcollections to keep every document well under Firestore's 1 MB limit.
6. All document IDs are validated against `^[a-zA-Z0-9_\-]+$` (max length 128) on single-document operations (`get`, `create`, `update`, `delete`).
7. Every string and array field enforces explicit size bounds; no shadow/unknown keys are allowed (`hasOnly`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-user read (User B reads User A's profile):** `GET /users/userA` as `userB`.
2. **Cross-user list (User B lists User A's resumes):** `LIST /users/userA/resumes` as `userB`.
3. **Cross-user write (User B writes a job match under User A's resume):** `SET /users/userA/resumes/res1/jobMatches/jm1` as `userB`.
4. **Cross-user update (User B flips done status on User A's roadmap):** `UPDATE /users/userA/roadmaps/rm1` as `userB`.
5. **Cross-user delete (User B deletes User A's interview session):** `DELETE /users/userA/interviewSessions/is1` as `userB`.
6. **Unauthenticated read:** `GET /users/userA` with `auth == null`.
7. **Unverified email write:** `SET /users/userA` with `email_verified: false`.
8. **Identity spoofing on create:** `SET /users/userA/roadmaps/rm1` as `userA` with `{ ownerId: "userB", ... }`.
9. **Shadow / ghost field injection:** `SET /users/userA` as `userA` with extra field `{ isAdmin: true }`.
10. **Immutable field tampering:** `UPDATE /users/userA` as `userA` attempting to change `ownerId` or `createdAt`.
11. **Value / size poisoning:** `SET /users/userA/mentorMessages/m1` as `userA` with `content` > 10,000 chars or `id` containing spaces/slashes (`"bad id!@#"`).
12. **Client-forged timestamp:** `SET /users/userA/resumes/res1` as `userA` with `createdAt` set to a past date instead of `serverTimestamp()`.
