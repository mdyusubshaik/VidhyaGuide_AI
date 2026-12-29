import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileText, Map as MapIcon, Files, Loader2 } from 'lucide-react';
import type { ResumeRow, RoadmapRow, StudentRow } from '../../shared/vgTypes.ts';
import type { PdfExportMode } from '../../services/vgPdfExport.ts';
import type { NoticeState } from '../ui/NoticeBanner.tsx';

interface DownloadPdfMenuProps {
  student: StudentRow;
  resume: ResumeRow;
  roadmap: RoadmapRow[];
  onNotice: (notice: NoticeState) => void;
}

const OPTIONS: Array<{
  mode: PdfExportMode;
  label: string;
  desc: string;
  icon: typeof FileText;
}> = [
  {
    mode: 'report',
    label: 'Resume report',
    desc: 'Score breakdown, matched skills, gaps and tips',
    icon: FileText,
  },
  {
    mode: 'plan',
    label: 'Learning plan',
    desc: 'Weekly topics, milestones, projects and links',
    icon: MapIcon,
  },
  {
    mode: 'both',
    label: 'Full guide',
    desc: 'Report followed by your learning plan',
    icon: Files,
  },
];

export function DownloadPdfMenu({
  student,
  resume,
  roadmap,
  onNotice,
}: DownloadPdfMenuProps) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState<PdfExportMode | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleExport = async (mode: PdfExportMode) => {
    if (exporting) return;
    setOpen(false);
    setExporting(mode);
    try {
      const { downloadVidyaGuidePdf } = await import('../../services/vgPdfExport.ts');
      const fileName = await downloadVidyaGuidePdf({
        student,
        resume,
        roadmap,
        mode,
      });
      onNotice({
        type: 'success',
        message: `Downloaded ${fileName} using only your saved data.`,
      });
    } catch (err) {
      onNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to generate PDF. Please try again.',
      });
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Download PDF"
        disabled={Boolean(exporting)}
        onClick={() => setOpen((prev) => !prev)}
        className="vg-btn-primary !py-2 !px-3 !text-xs min-h-[36px]"
      >
        {exporting ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="sm:hidden">{exporting ? 'Saving...' : 'PDF'}</span>
        <span className="hidden sm:inline">{exporting ? 'Creating PDF...' : 'Download PDF'}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Download PDF options"
          className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-1.5 z-50"
        >
          {OPTIONS.map(({ mode, label, desc, icon: Icon }) => (
            <button
              key={mode}
              type="button"
              role="menuitem"
              onClick={() => handleExport(mode)}
              className="w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Icon className="w-4 h-4 mt-0.5 text-[var(--vg-primary-text)] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-tight">{label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{desc}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
