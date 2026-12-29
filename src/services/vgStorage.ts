import type {
  InterviewSessionRecord,
  InterviewTurn,
  MentorMessageRow,
  ResumeRow,
  RoadmapRow,
  StudentRow,
} from '../shared/vgTypes.ts';

// Guest/local browser-storage keys — kept strictly separate from signed-in account data.
// Sign-out NEVER deletes guest data that was not explicitly imported.
const GUEST_KEYS = {
  students: 'students',
  resumes: 'resumes',
  roadmaps: 'roadmaps',
  mentor: 'vidyaguide_mentor_messages',
  interviews: 'vidyaguide_interview_turns',
  interviewSessions: 'vidyaguide_interview_sessions',
  activeStudentId: 'vidyaguide_active_student_id',
} as const;

// Prefix for any browser keys scoped to a signed-in session (cleared on sign-out).
const SIGNED_IN_KEY_PREFIX = 'vg_signed_in_';

export interface GuestDataSnapshot {
  student: StudentRow | null;
  resumes: ResumeRow[];
  roadmaps: RoadmapRow[];
  mentorMessages: MentorMessageRow[];
  interviewTurns: InterviewTurn[];
  interviewSessions: InterviewSessionRecord[];
}

function readTable<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeTable<T>(key: string, rows: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch (err) {
    console.error('Browser storage write failed:', err);
  }
}

export const vgStorage = {
  getActiveStudent(): StudentRow | null {
    const activeId = window.localStorage.getItem(GUEST_KEYS.activeStudentId);
    const list = readTable<StudentRow>(GUEST_KEYS.students);
    if (!list.length) return null;
    if (activeId) {
      const found = list.find((s) => s.id === activeId);
      if (found) return found;
    }
    return list[list.length - 1];
  },

  saveStudent(input: Omit<StudentRow, 'id'> & { id?: string }): StudentRow {
    const list = readTable<StudentRow>(GUEST_KEYS.students);
    const id = input.id || `stu_${Date.now()}`;
    const row: StudentRow = {
      id,
      name: input.name,
      branch: input.branch,
      year: input.year,
      target_role: input.target_role,
    };
    const idx = list.findIndex((s) => s.id === id);
    if (idx >= 0) list[idx] = row;
    else list.push(row);
    writeTable(GUEST_KEYS.students, list);
    window.localStorage.setItem(GUEST_KEYS.activeStudentId, id);
    return row;
  },

  getResumeHistory(studentId: string): ResumeRow[] {
    return readTable<ResumeRow>(GUEST_KEYS.resumes)
      .filter((r) => r.student_id === studentId)
      .sort((a, b) => {
        const ta = Date.parse(a.analyzed_at || '') || 0;
        const tb = Date.parse(b.analyzed_at || '') || 0;
        return ta - tb;
      });
  },

  getLatestResume(studentId: string): ResumeRow | null {
    const list = this.getResumeHistory(studentId);
    return list.length ? list[list.length - 1] : null;
  },

  saveResume(row: ResumeRow): ResumeRow {
    const list = readTable<ResumeRow>(GUEST_KEYS.resumes);
    const idx = list.findIndex((r) => r.id === row.id);
    if (idx >= 0) list[idx] = row;
    else list.push(row);
    writeTable(GUEST_KEYS.resumes, list);
    return row;
  },

  deleteResume(studentId: string, resumeId: string): ResumeRow[] {
    const remaining = readTable<ResumeRow>(GUEST_KEYS.resumes).filter((r) => r.id !== resumeId);
    writeTable(GUEST_KEYS.resumes, remaining);
    return remaining
      .filter((r) => r.student_id === studentId)
      .sort((a, b) => {
        const ta = Date.parse(a.analyzed_at || '') || 0;
        const tb = Date.parse(b.analyzed_at || '') || 0;
        return ta - tb;
      });
  },

  clearResumeHistory(studentId: string): void {
    const others = readTable<ResumeRow>(GUEST_KEYS.resumes).filter((r) => r.student_id !== studentId);
    writeTable(GUEST_KEYS.resumes, others);
  },

  getRoadmaps(studentId: string): RoadmapRow[] {
    return readTable<RoadmapRow>(GUEST_KEYS.roadmaps)
      .filter((r) => r.student_id === studentId)
      .sort((a, b) => a.week - b.week);
  },

  replaceRoadmaps(studentId: string, rows: RoadmapRow[]): RoadmapRow[] {
    const others = readTable<RoadmapRow>(GUEST_KEYS.roadmaps).filter((r) => r.student_id !== studentId);
    const merged = [...others, ...rows];
    writeTable(GUEST_KEYS.roadmaps, merged);
    return rows;
  },

  toggleRoadmapStatus(roadmapId: string): RoadmapRow[] {
    const list = readTable<RoadmapRow>(GUEST_KEYS.roadmaps);
    const target = list.find((r) => r.id === roadmapId);
    if (!target) return [];
    target.status = target.status === 'done' ? 'pending' : 'done';
    writeTable(GUEST_KEYS.roadmaps, list);
    return list
      .filter((r) => r.student_id === target.student_id)
      .sort((a, b) => a.week - b.week);
  },

  getMentorMessages(studentId: string): MentorMessageRow[] {
    return readTable<MentorMessageRow>(GUEST_KEYS.mentor).filter((m) => m.student_id === studentId);
  },

  appendMentorMessage(msg: MentorMessageRow): MentorMessageRow[] {
    const list = readTable<MentorMessageRow>(GUEST_KEYS.mentor);
    list.push(msg);
    writeTable(GUEST_KEYS.mentor, list);
    return list.filter((m) => m.student_id === msg.student_id);
  },

  clearMentorMessages(studentId: string): void {
    const others = readTable<MentorMessageRow>(GUEST_KEYS.mentor).filter((m) => m.student_id !== studentId);
    writeTable(GUEST_KEYS.mentor, others);
  },

  getInterviewTurns(studentId: string): Array<InterviewTurn & { student_id: string }> {
    return readTable<InterviewTurn & { student_id: string }>(GUEST_KEYS.interviews).filter(
      (t) => t.student_id === studentId,
    );
  },

  saveInterviewTurns(studentId: string, turns: InterviewTurn[]): void {
    const others = readTable<InterviewTurn & { student_id: string }>(GUEST_KEYS.interviews).filter(
      (t) => t.student_id !== studentId,
    );
    writeTable(GUEST_KEYS.interviews, [...others, ...turns.map((t) => ({ ...t, student_id: studentId }))]);
  },

  getInterviewSessions(studentId: string): InterviewSessionRecord[] {
    return readTable<InterviewSessionRecord>(GUEST_KEYS.interviewSessions)
      .filter((s) => s.student_id === studentId)
      .sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));
  },

  saveInterviewSession(session: InterviewSessionRecord): InterviewSessionRecord[] {
    const list = readTable<InterviewSessionRecord>(GUEST_KEYS.interviewSessions);
    const idx = list.findIndex((s) => s.id === session.id);
    if (idx >= 0) list[idx] = session;
    else list.unshift(session);
    writeTable(GUEST_KEYS.interviewSessions, list);
    return list
      .filter((s) => s.student_id === session.student_id)
      .sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));
  },

  deleteInterviewSession(studentId: string, sessionId: string): InterviewSessionRecord[] {
    const remaining = readTable<InterviewSessionRecord>(GUEST_KEYS.interviewSessions).filter(
      (s) => s.id !== sessionId,
    );
    writeTable(GUEST_KEYS.interviewSessions, remaining);
    return remaining
      .filter((s) => s.student_id === studentId)
      .sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));
  },

  clearInterviewSessions(studentId: string): void {
    const others = readTable<InterviewSessionRecord>(GUEST_KEYS.interviewSessions).filter(
      (s) => s.student_id !== studentId,
    );
    writeTable(GUEST_KEYS.interviewSessions, others);
  },

  // Returns true only if there is meaningful unimported guest data in this browser
  hasGuestData(): boolean {
    const student = this.getActiveStudent();
    if (!student) {
      return readTable<ResumeRow>(GUEST_KEYS.resumes).length > 0;
    }
    return (
      this.getResumeHistory(student.id).length > 0 ||
      this.getRoadmaps(student.id).length > 0 ||
      this.getMentorMessages(student.id).length > 0 ||
      this.getInterviewSessions(student.id).length > 0 ||
      this.getInterviewTurns(student.id).length > 0
    );
  },

  // Exports all unimported guest data belonging to the active guest profile
  exportGuestSnapshot(): GuestDataSnapshot {
    const student = this.getActiveStudent();
    if (!student) {
      return {
        student: null,
        resumes: [],
        roadmaps: [],
        mentorMessages: [],
        interviewTurns: [],
        interviewSessions: [],
      };
    }
    return {
      student,
      resumes: this.getResumeHistory(student.id),
      roadmaps: this.getRoadmaps(student.id),
      mentorMessages: this.getMentorMessages(student.id),
      interviewTurns: this.getInterviewTurns(student.id).map(({ student_id: _, ...rest }) => rest),
      interviewSessions: this.getInterviewSessions(student.id),
    };
  },

  // Call ONLY after every imported item is confirmed saved in Firestore (or on explicit Delete my data)
  clearGuestData(): void {
    Object.values(GUEST_KEYS).forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // ignore storage errors
      }
    });
  },

  // Called on sign-out: removes ONLY signed-in session keys, leaving unimported guest keys untouched.
  clearSignedInSessionData(): void {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(SIGNED_IN_KEY_PREFIX)) {
          toRemove.push(key);
        }
      }
      toRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
  },

  clearAll(): void {
    this.clearGuestData();
    this.clearSignedInSessionData();
  },
};
