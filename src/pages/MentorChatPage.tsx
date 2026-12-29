import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, GraduationCap } from 'lucide-react';
import { api } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { MarkdownText } from '../components/MarkdownText.tsx';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

interface Conversation {
  id: number;
  message: string;
  response: string;
  createdAt: string;
}

const STARTER_PROMPTS = [
  'What should I learn this week based on my target role?',
  'How can I improve my resume projects section?',
  'Suggest internship preparation steps for the next 4 weeks.',
  'Which projects should I build to close my skill gaps?',
  'Explain Python fundamentals step by step from the basics.',
];

export function MentorChatPage() {
  const { student } = useAuth();
  const [history, setHistory] = useState<Conversation[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .getMentorHistory()
      .then((res) => setHistory(res.history))
      .catch((err) =>
        setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Unable to load chat history.' }),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setNotice(null);
    setInput('');
    setSending(true);
    try {
      const res = await api.sendMentorMessage(trimmed);
      setHistory((prev) => [...prev, res.conversation]);
    } catch (err) {
      setInput(trimmed);
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to reach AI Career Mentor.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleClear = async () => {
    try {
      await api.clearMentorHistory();
      setHistory([]);
      setNotice({ type: 'success', message: 'Conversation history cleared.' });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to clear chat history.',
      });
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] max-h-[820px] space-y-4">
      <div className="flex items-start justify-between gap-4 shrink-0">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">AI Career Mentor</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Personalized guidance using your saved profile, resume analysis, assessments, and roadmap.
          </p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear history</span>
          </button>
        )}
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
        {loading ? (
          <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
        ) : history.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-5">
            <div className="w-12 h-12 rounded-xl bg-[#0F1B3D] text-white flex items-center justify-center">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">
                Ask VidyaGuide AI anything about your career path
              </h3>
              <p className="text-sm text-slate-500">
                Answers incorporate your target role ({student?.targetRole || 'not set'}), saved resume findings, and verified quiz scores.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 bg-[#F8F9FC] text-xs font-medium text-slate-700 hover:border-[#6D28D9] hover:text-[#0F1B3D] transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          history.map((item) => (
            <div key={item.id} className="space-y-4">
              <div className="flex justify-end">
                <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-[#0F1B3D] text-white px-4 py-3 text-sm leading-relaxed">
                  {item.message}
                </div>
              </div>
              <div className="flex justify-start">
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-[#F8F9FC] border border-slate-200 px-5 py-4">
                  <p className="text-xs font-semibold text-[#6D28D9] mb-2">VidyaGuide AI Mentor</p>
                  <MarkdownText content={item.response} />
                </div>
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-tl-sm bg-[#F8F9FC] border border-slate-200 px-5 py-3.5 text-sm text-slate-600">
              Thinking through your profile context...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="flex items-end gap-3 shrink-0">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage(input);
            }
          }}
          placeholder="Ask about skills, projects, resume edits, concepts, or interview prep..."
          className="flex-1 resize-none rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 focus:border-[#6D28D9]"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          aria-label="Send message"
          className="h-[52px] px-5 rounded-xl bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-50 inline-flex items-center gap-2 transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
