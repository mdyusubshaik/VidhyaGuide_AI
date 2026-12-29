import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Send, Trash2 } from 'lucide-react';
import type { MentorMessageRow, ResumeRow, RoadmapRow, StudentRow } from '../../shared/vgTypes.ts';
import { vgApi } from '../../services/vgApi.ts';
import { MarkdownText } from '../MarkdownText.tsx';
import { NoticeBanner, type NoticeState } from '../ui/NoticeBanner.tsx';

interface MentorTabProps {
  student: StudentRow;
  resume: ResumeRow;
  roadmap: RoadmapRow[];
  messages: MentorMessageRow[];
  onAppend: (msg: MentorMessageRow) => void;
  onClear: () => void;
}

const STARTERS = [
  'What should I work on first this week?',
  'How do I raise my resume score honestly?',
  'Explain my missing skills in simple terms.',
  'Suggest a project that proves my target role skills.',
];

export function MentorTab({ student, resume, roadmap, messages, onAppend, onClear }: MentorTabProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [failedMessage, setFailedMessage] = useState<{ id: string; content: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const buildContext = () => {
    const doneWeeks = roadmap.filter((r) => r.status === 'done').map((r) => `W${r.week}: ${r.topic}`);
    const pendingWeeks = roadmap.filter((r) => r.status !== 'done').map((r) => `W${r.week}: ${r.topic}`);
    return [
      `Student: ${student.name}, ${student.branch}, ${student.year}, Target Role: ${student.target_role}`,
      `Resume Score: ${resume.score}/100 (Role skills ${resume.breakdown.role_skills.score}/60, Projects & exp ${resume.breakdown.projects_and_experience.score}/20, Education ${resume.breakdown.education.score}/10, Email ${resume.breakdown.contact_email.score}/5, Profile link ${resume.breakdown.profile_link.score}/5)`,
      `Verified Matched Skills: ${resume.analysis_json.matched_skills.join(', ') || 'None'}`,
      `Missing Skills: ${resume.analysis_json.missing_skills.join(', ') || 'None'}`,
      `Weekly Study Hours: ${resume.weekly_study_hours || 8}`,
      `Follow-up Answers: ${JSON.stringify(resume.follow_up_answers)}`,
      resume.quiz_result
        ? `Quiz Result: ${resume.quiz_result.score_pct}% | Strong: ${resume.quiz_result.strong_topics.join(', ') || 'None'} | Weak: ${resume.quiz_result.weak_topics.join(', ') || 'None'}`
        : 'Quiz Result: Not taken yet',
      `Learning Plan Done: ${doneWeeks.join('; ') || 'None'}`,
      `Learning Plan Upcoming: ${pendingWeeks.join('; ') || 'None'}`,
    ].join('\n');
  };

  const requestReply = async (
    targetMsg: { id: string; content: string },
    historyMessages: MentorMessageRow[],
  ) => {
    setSending(true);
    setNotice(null);
    try {
      const res = await vgApi.mentorChat({
        message: targetMsg.content,
        contextSummary: buildContext(),
        history: historyMessages
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content })),
      });
      setFailedMessage(null);
      onAppend({
        id: `m_${Date.now()}_a`,
        student_id: student.id,
        role: 'mentor',
        content: res.reply,
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      setFailedMessage(targetMsg);
      setNotice({
        type: 'error',
        message: `${err instanceof Error ? err.message : 'Unable to reach mentor right now.'} Your message was kept below — click Retry to send it again.`,
      });
    } finally {
      setSending(false);
    }
  };

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setInput('');
    setFailedMessage(null);

    const studentMsg: MentorMessageRow = {
      id: `m_${Date.now()}_s`,
      student_id: student.id,
      role: 'student',
      content: clean,
      created_at: new Date().toISOString(),
    };
    onAppend(studentMsg);
    await requestReply({ id: studentMsg.id, content: clean }, [...messages, studentMsg]);
  };

  const retryFailed = async () => {
    if (!failedMessage || sending) return;
    // Reuse the existing message history without appending a duplicate student message
    await requestReply(failedMessage, messages);
  };

  const handleClear = () => {
    setFailedMessage(null);
    setNotice(null);
    onClear();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    send(input);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-slate-600">
          Knows your verified report ({resume.score}/100), missing skills, quiz results, and weekly plan.
        </p>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-700"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear chat</span>
          </button>
        )}
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {failedMessage && !sending && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <span className="truncate max-w-full">
            Failed to get a reply for: <strong>"{failedMessage.content}"</strong>
          </span>
          <button
            type="button"
            onClick={retryFailed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6D28D9] text-white font-semibold hover:bg-[#5B21B6] transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-5 h-[430px] overflow-y-auto space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
            <p className="text-sm font-medium text-[#0F1B3D]">Ask your VidyaGuide mentor a question</p>
            <div className="flex flex-wrap justify-center gap-2 max-w-xl">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-[#F8F9FC] text-xs text-slate-700 hover:border-[#6D28D9] hover:text-[#0F1B3D]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) =>
            m.role === 'student' ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-[#0F1B3D] text-white px-4 py-2.5 text-sm leading-relaxed">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={m.id} className="flex justify-start">
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-[#F8F9FC] border border-slate-200 px-4 py-3">
                  <p className="text-xs font-semibold text-[#6D28D9] mb-1.5">VidyaGuide Mentor</p>
                  <MarkdownText content={m.content} />
                </div>
              </div>
            ),
          )
        )}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-[#F8F9FC] border border-slate-200 px-4 py-2.5 text-sm text-slate-500">
              Reviewing your report and plan...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex items-end gap-3">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Ask about your score, missing skills, projects, or study plan..."
          className="flex-1 resize-none rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="h-[52px] px-5 rounded-xl bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-50 inline-flex items-center gap-2 shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
