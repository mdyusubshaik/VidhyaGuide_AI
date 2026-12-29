import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  TARGET_ROLES,
  ACADEMIC_YEARS,
  LEARNING_PREFERENCES,
} from '../shared/constants.ts';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

export function ProfilePage() {
  const { student, setStudent } = useAuth();
  const [name, setName] = useState('');
  const [college, setCollege] = useState('');
  const [degree, setDegree] = useState('');
  const [branch, setBranch] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [interestsText, setInterestsText] = useState('');
  const [preferredDomain, setPreferredDomain] = useState('');
  const [targetRole, setTargetRole] = useState('Full Stack Developer');
  const [learningPreferences, setLearningPreferences] = useState('Project-based');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    if (student) {
      setName(student.name || '');
      setCollege(student.college || '');
      setDegree(student.degree || '');
      setBranch(student.branch || '');
      setAcademicYear(student.academicYear || '');
      setGraduationYear(student.graduationYear || '');
      setSkillsText((student.technicalSkills || []).join(', '));
      setInterestsText((student.interests || []).join(', '));
      setPreferredDomain(student.preferredDomain || '');
      setTargetRole(student.targetRole || 'Full Stack Developer');
      setLearningPreferences(student.learningPreferences || 'Project-based');
    }
  }, [student]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSaving(true);
    try {
      const technicalSkills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const interests = interestsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.updateProfile({
        name: name.trim(),
        college: college.trim(),
        degree: degree.trim(),
        branch: branch.trim(),
        academicYear,
        graduationYear: graduationYear.trim(),
        technicalSkills,
        interests,
        preferredDomain: preferredDomain.trim(),
        targetRole,
        learningPreferences,
      });
      setStudent(res.profile);
      setNotice({ type: 'success', message: 'Your student profile has been saved.' });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save profile changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">My Profile</h2>
        <p className="text-sm text-slate-600 mt-1">
          Keep your academic details, skills, and target career role accurate so recommendations remain relevant.
        </p>
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-600">Full Name</label>
            <input
              id="prof-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-email" className="block text-xs font-semibold text-slate-600">Email Address</label>
            <input
              id="prof-email"
              disabled
              value={student?.email || ''}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="prof-college" className="block text-xs font-semibold text-slate-600">College / University</label>
            <input
              id="prof-college"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              placeholder="e.g., National Institute of Technology"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-degree" className="block text-xs font-semibold text-slate-600">Degree</label>
            <input
              id="prof-degree"
              value={degree}
              onChange={(e) => setDegree(e.target.value)}
              placeholder="e.g., B.Tech, B.Sc, MCA"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-branch" className="block text-xs font-semibold text-slate-600">Branch / Major</label>
            <input
              id="prof-branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="e.g., Computer Science"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-year" className="block text-xs font-semibold text-slate-600">Academic Year</label>
            <select
              id="prof-year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              <option value="">Select year</option>
              {ACADEMIC_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-grad" className="block text-xs font-semibold text-slate-600">Graduation Year</label>
            <input
              id="prof-grad"
              value={graduationYear}
              onChange={(e) => setGraduationYear(e.target.value)}
              placeholder="e.g., 2027"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label htmlFor="prof-role" className="block text-xs font-semibold text-slate-600">Target Job Role</label>
              <select
                id="prof-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              >
                {TARGET_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-domain" className="block text-xs font-semibold text-slate-600">Preferred Career Domain</label>
              <input
                id="prof-domain"
                value={preferredDomain}
                onChange={(e) => setPreferredDomain(e.target.value)}
                placeholder="e.g., Web Engineering, Applied AI"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-skills" className="block text-xs font-semibold text-slate-600">
              Self-Reported Technical Skills (comma separated)
            </label>
            <input
              id="prof-skills"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="e.g., Python, SQL, HTML, CSS, JavaScript, Git"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <p className="text-xs text-slate-500">
              Skills listed here help tailor quizzes; mastery is only counted after verification through assessments.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-interests" className="block text-xs font-semibold text-slate-600">
              Career Interests (comma separated)
            </label>
            <input
              id="prof-interests"
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              placeholder="e.g., Backend Systems, Data Visualization, Cloud Infrastructure"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-pref" className="block text-xs font-semibold text-slate-600">Learning Preference</label>
            <select
              id="prof-pref"
              value={learningPreferences}
              onChange={(e) => setLearningPreferences(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              {LEARNING_PREFERENCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
