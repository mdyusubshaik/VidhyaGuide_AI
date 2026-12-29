import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2, LogOut } from 'lucide-react';
import { api } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

export function SettingsPage() {
  const { student, signOut } = useAuth();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const handleClearData = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.deleteAllStudentData();
      setConfirmDelete(false);
      setNotice({ type: 'success', message: res.message });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete career data.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">Settings</h2>
        <p className="text-sm text-slate-600 mt-1">
          Manage your account session and personal career data stored in VidyaGuide AI.
        </p>
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Account & Session</h3>
        <div className="text-sm text-slate-600 space-y-1">
          <p><strong className="text-slate-800">Signed in as:</strong> {student?.email || '—'}</p>
          <p><strong className="text-slate-800">Authentication:</strong> Google Sign-In (Firebase Authentication)</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-[#0F1B3D] hover:bg-slate-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out of this device</span>
        </button>
      </section>

      <section className="bg-white rounded-2xl border border-rose-200 p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-base font-semibold text-rose-900">Privacy & Data Deletion</h3>
          <p className="text-sm text-slate-600">
            Permanently delete all uploaded resumes, analysis reports, skill assessments, career recommendations, learning roadmaps, mentor chats, and mock interview history linked to your account.
          </p>
        </div>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-300 text-sm font-medium text-rose-700 hover:bg-rose-50 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete My Career Data</span>
          </button>
        ) : (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-3">
            <p className="text-sm font-medium text-rose-900">
              This action permanently removes your saved career records and cannot be undone.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleClearData}
                className="px-4 py-2 rounded-lg bg-rose-700 text-white text-sm font-medium hover:bg-rose-800 disabled:opacity-60"
              >
                {busy ? 'Deleting...' : 'Confirm Permanent Deletion'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
