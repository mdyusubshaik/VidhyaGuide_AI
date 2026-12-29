import { jsPDF } from 'jspdf';
import type { ResumeRow, RoadmapRow, StudentRow } from '../shared/vgTypes.ts';
import { matchTrustedResources } from './vgResources.ts';

export type PdfExportMode = 'report' | 'plan' | 'both';

export interface PdfFontBundle {
  regularBase64: string;
  boldBase64: string;
}

export interface PdfExportInput {
  student: StudentRow;
  resume: ResumeRow;
  roadmap: RoadmapRow[];
  mode: PdfExportMode;
  fonts?: PdfFontBundle;
}

const FONT_FAMILY = 'DejaVuSans';
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 16;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 18;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const COLORS = {
  navy: [15, 27, 61] as [number, number, number],
  purple: [109, 40, 217] as [number, number, number],
  link: [91, 33, 182] as [number, number, number],
  text: [30, 41, 59] as [number, number, number],
  muted: [100, 116, 139] as [number, number, number],
  border: [226, 232, 240] as [number, number, number],
  surface: [248, 249, 252] as [number, number, number],
  greenBg: [236, 253, 245] as [number, number, number],
  greenText: [4, 120, 87] as [number, number, number],
  amberBg: [255, 251, 235] as [number, number, number],
  amberText: [146, 64, 14] as [number, number, number],
  roseBg: [255, 241, 242] as [number, number, number],
  roseText: [159, 18, 57] as [number, number, number],
};

let cachedFonts: PdfFontBundle | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadBrowserUnicodeFonts(): Promise<PdfFontBundle> {
  if (cachedFonts) return cachedFonts;
  const [regRes, boldRes] = await Promise.all([
    fetch('/fonts/DejaVuSans.ttf'),
    fetch('/fonts/DejaVuSans-Bold.ttf'),
  ]);
  if (!regRes.ok || !boldRes.ok) {
    throw new Error('Could not load PDF font files. Please refresh and try again.');
  }
  const [regBuf, boldBuf] = await Promise.all([
    regRes.arrayBuffer(),
    boldRes.arrayBuffer(),
  ]);
  cachedFonts = {
    regularBase64: arrayBufferToBase64(regBuf),
    boldBase64: arrayBufferToBase64(boldBuf),
  };
  return cachedFonts;
}

/**
 * Normalize line endings and strip zero-width/control characters while keeping
 * real Unicode characters (diacritics, smart quotes, dashes, arrows, etc.).
 */
function cleanText(raw: string | null | undefined): string {
  if (!raw) return '';
  return String(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed);
}

function normalizeLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) return trimmed;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
  if (/^(github\.com|linkedin\.com|www\.)/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

function formatDate(iso: string | undefined): string {
  if (!iso) return 'N/A';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function slugifyFileName(value: string): string {
  const cleaned = cleanText(value)
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'Student';
}

/**
 * Wraps text strictly inside `maxWidth` (including ultra-long unbroken tokens like URLs).
 */
function wrapTextSafe(doc: jsPDF, rawText: string, maxWidth: number): string[] {
  const text = cleanText(rawText);
  if (!text) return [];
  const paragraphs = text.split('\n');
  const result: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push('');
      continue;
    }
    const roughLines = doc.splitTextToSize(para, maxWidth) as string[];
    for (const line of roughLines) {
      if (doc.getTextWidth(line) <= maxWidth + 0.2) {
        result.push(line);
        continue;
      }
      // Hard-break ultra-long unbroken words/URLs character by character
      let chunk = '';
      for (const ch of Array.from(line)) {
        const next = chunk + ch;
        if (chunk && doc.getTextWidth(next) > maxWidth) {
          result.push(chunk);
          chunk = ch;
        } else {
          chunk = next;
        }
      }
      if (chunk) result.push(chunk);
    }
  }
  return result;
}

class PdfWriter {
  public doc: jsPDF;
  public y = MARGIN_TOP;
  private maxBottom = PAGE_H - MARGIN_BOTTOM;

  constructor(fonts: PdfFontBundle) {
    this.doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    this.doc.addFileToVFS('DejaVuSans.ttf', fonts.regularBase64);
    this.doc.addFont('DejaVuSans.ttf', FONT_FAMILY, 'normal');
    this.doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.boldBase64);
    this.doc.addFont('DejaVuSans-Bold.ttf', FONT_FAMILY, 'bold');
    this.setFont('normal', 9.5);
  }

  public setFont(weight: 'normal' | 'bold', sizePt: number) {
    this.doc.setFont(FONT_FAMILY, weight);
    this.doc.setFontSize(sizePt);
  }

  public setColor(rgb: [number, number, number]) {
    this.doc.setTextColor(rgb[0], rgb[1], rgb[2]);
  }

  public newPage() {
    this.doc.addPage();
    this.y = MARGIN_TOP + 2;
  }

  public ensureSpace(heightMm: number) {
    if (this.y + heightMm > this.maxBottom) {
      this.newPage();
    }
  }

  public addGap(mm: number) {
    this.y += mm;
  }

  public drawPageBanner(title: string, subtitle: string) {
    const h = 24;
    this.doc.setFillColor(...COLORS.navy);
    this.doc.roundedRect(MARGIN_X, this.y, CONTENT_W, h, 3, 3, 'F');
    this.doc.setFillColor(...COLORS.purple);
    this.doc.rect(MARGIN_X, this.y, 2.5, h, 'F');

    this.setFont('bold', 16);
    this.setColor([255, 255, 255]);
    this.doc.text(cleanText(title), MARGIN_X + 7, this.y + 10.5);

    this.setFont('normal', 9);
    this.setColor([203, 213, 225]);
    const subLines = wrapTextSafe(this.doc, subtitle, CONTENT_W - 14);
    if (subLines.length > 0) {
      this.doc.text(subLines[0], MARGIN_X + 7, this.y + 17.5);
    }
    this.y += h + 6;
  }

  public drawSectionHeading(title: string) {
    this.ensureSpace(14);
    this.setFont('bold', 12);
    this.setColor(COLORS.navy);
    this.doc.text(cleanText(title), MARGIN_X, this.y + 4.5);
    this.doc.setDrawColor(...COLORS.purple);
    this.doc.setLineWidth(0.5);
    this.doc.line(MARGIN_X, this.y + 6.5, MARGIN_X + 18, this.y + 6.5);
    this.doc.setDrawColor(...COLORS.border);
    this.doc.setLineWidth(0.25);
    this.doc.line(MARGIN_X + 18, this.y + 6.5, MARGIN_X + CONTENT_W, this.y + 6.5);
    this.y += 11;
  }

  public writeLines(
    text: string,
    opts: {
      x?: number;
      maxWidth?: number;
      weight?: 'normal' | 'bold';
      size?: number;
      color?: [number, number, number];
      lineHeight?: number;
    } = {},
  ) {
    const x = opts.x ?? MARGIN_X;
    const maxWidth = opts.maxWidth ?? CONTENT_W - (x - MARGIN_X);
    const weight = opts.weight ?? 'normal';
    const size = opts.size ?? 9;
    const color = opts.color ?? COLORS.text;
    const lineHeight = opts.lineHeight ?? size * 0.45;

    this.setFont(weight, size);
    this.setColor(color);
    const lines = wrapTextSafe(this.doc, text, maxWidth);

    for (const line of lines) {
      this.ensureSpace(lineHeight + 1);
      if (line) {
        this.doc.text(line, x, this.y + lineHeight * 0.72);
      }
      this.y += lineHeight;
    }
  }

  public writeLink(
    label: string,
    url: string,
    opts: {
      x?: number;
      maxWidth?: number;
      size?: number;
      lineHeight?: number;
      weight?: 'normal' | 'bold';
    } = {},
  ) {
    const safeUrl = isSafeUrl(url) ? url.trim() : null;
    if (!safeUrl) {
      this.writeLines(label, opts);
      return;
    }

    const x = opts.x ?? MARGIN_X;
    const maxWidth = opts.maxWidth ?? CONTENT_W - (x - MARGIN_X);
    const size = opts.size ?? 8.5;
    const lineHeight = opts.lineHeight ?? size * 0.46;
    const weight = opts.weight ?? 'normal';

    this.setFont(weight, size);
    this.setColor(COLORS.link);
    const lines = wrapTextSafe(this.doc, label, maxWidth);

    for (const line of lines) {
      this.ensureSpace(lineHeight + 1);
      if (line) {
        const baselineY = this.y + lineHeight * 0.72;
        this.doc.text(line, x, baselineY);
        const w = Math.min(maxWidth, this.doc.getTextWidth(line));
        this.doc.setDrawColor(...COLORS.link);
        this.doc.setLineWidth(0.2);
        this.doc.line(x, baselineY + 0.6, x + w, baselineY + 0.6);
        this.doc.link(x, this.y, Math.max(w, 8), lineHeight, { url: safeUrl });
      }
      this.y += lineHeight;
    }
  }

  public drawProgressBar(x: number, y: number, width: number, height: number, pct: number, color = COLORS.purple) {
    const clamped = Math.max(0, Math.min(100, pct));
    this.doc.setFillColor(226, 232, 240);
    this.doc.roundedRect(x, y, width, height, height / 2, height / 2, 'F');
    if (clamped > 0) {
      this.doc.setFillColor(...color);
      this.doc.roundedRect(x, y, Math.max(height, (width * clamped) / 100), height, height / 2, height / 2, 'F');
    }
  }

  public drawBadge(
    label: string,
    x: number,
    y: number,
    bg: [number, number, number],
    fg: [number, number, number],
    fontSize = 7.5,
  ): number {
    this.setFont('bold', fontSize);
    const textW = this.doc.getTextWidth(label);
    const padX = 2.6;
    const badgeW = textW + padX * 2;
    const badgeH = 5;
    this.doc.setFillColor(...bg);
    this.doc.roundedRect(x, y, badgeW, badgeH, 1.5, 1.5, 'F');
    this.setColor(fg);
    this.doc.text(label, x + padX, y + 3.55);
    return badgeW;
  }

  public stampFooters(studentName: string, targetRole: string) {
    const total = this.doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      this.doc.setPage(p);
      this.doc.setDrawColor(...COLORS.border);
      this.doc.setLineWidth(0.25);
      this.doc.line(MARGIN_X, PAGE_H - 12.5, PAGE_W - MARGIN_X, PAGE_H - 12.5);

      this.setFont('normal', 7.5);
      this.setColor(COLORS.muted);
      const leftText = cleanText(`VidyaGuide · ${studentName} · ${targetRole}`);
      const maxLeftW = CONTENT_W - 28;
      let displayLeft = leftText;
      while (displayLeft.length > 10 && this.doc.getTextWidth(displayLeft) > maxLeftW) {
        displayLeft = displayLeft.slice(0, -4) + '...';
      }
      this.doc.text(displayLeft, MARGIN_X, PAGE_H - 8.5);
      this.doc.text(`Page ${p} of ${total}`, PAGE_W - MARGIN_X, PAGE_H - 8.5, { align: 'right' });
    }
  }
}

function renderReportSection(writer: PdfWriter, student: StudentRow, resume: ResumeRow) {
  const analyzedDate = formatDate(resume.analyzed_at);
  const role = resume.analysis_json.target_role;
  const breakdown = resume.breakdown;

  writer.drawPageBanner(
    'VidyaGuide · Resume Report',
    `Saved resume evaluation for ${role} · Generated from verified data only`,
  );

  // Student info card
  const infoStartY = writer.y;
  const cardPad = 4;
  const colW = (CONTENT_W - cardPad * 3) / 2;

  const emailLink = breakdown.contact_email.value || resume.extracted_json.email || '';
  const profileLinkRaw =
    breakdown.profile_link.value || resume.extracted_json.profile_links?.[0] || '';
  const extraRows = (emailLink ? 1 : 0) + (profileLinkRaw ? 1 : 0);
  const boxH = 22 + extraRows * 5.2;

  writer.ensureSpace(boxH + 4);
  writer.doc.setFillColor(...COLORS.surface);
  writer.doc.setDrawColor(...COLORS.border);
  writer.doc.setLineWidth(0.3);
  writer.doc.roundedRect(MARGIN_X, infoStartY, CONTENT_W, boxH, 2.5, 2.5, 'FD');

  const drawMetaPair = (label: string, value: string, x: number, y: number, w: number) => {
    writer.setFont('bold', 7.5);
    writer.setColor(COLORS.muted);
    writer.doc.text(label.toUpperCase(), x, y);
    writer.setFont('bold', 9.5);
    writer.setColor(COLORS.navy);
    const wrapped = wrapTextSafe(writer.doc, value || 'Not provided', w);
    writer.doc.text(wrapped[0] || 'Not provided', x, y + 4.3);
  };

  drawMetaPair('Student Name', student.name, MARGIN_X + cardPad, infoStartY + 5.5, colW);
  drawMetaPair('Target Role', role, MARGIN_X + cardPad * 2 + colW, infoStartY + 5.5, colW);
  drawMetaPair(
    'Branch & Year',
    [student.branch, student.year].filter(Boolean).join(' · ') || 'Not provided',
    MARGIN_X + cardPad,
    infoStartY + 14.5,
    colW,
  );
  drawMetaPair('Analyzed Date', analyzedDate, MARGIN_X + cardPad * 2 + colW, infoStartY + 14.5, colW);

  writer.y = infoStartY + 21.5;
  if (emailLink) {
    const mailUrl = normalizeLinkUrl(emailLink);
    writer.setFont('normal', 8);
    writer.setColor(COLORS.muted);
    writer.doc.text('Email:', MARGIN_X + cardPad, writer.y + 2.8);
    const labelX = MARGIN_X + cardPad + 13;
    if (mailUrl) {
      writer.writeLink(emailLink, mailUrl, {
        x: labelX,
        maxWidth: CONTENT_W - cardPad * 2 - 13,
        size: 8,
        lineHeight: 4.5,
      });
    } else {
      writer.writeLines(emailLink, {
        x: labelX,
        maxWidth: CONTENT_W - cardPad * 2 - 13,
        size: 8,
        lineHeight: 4.5,
      });
    }
  }
  if (profileLinkRaw) {
    const safeProfile = normalizeLinkUrl(profileLinkRaw);
    writer.setFont('normal', 8);
    writer.setColor(COLORS.muted);
    writer.doc.text('Profile:', MARGIN_X + cardPad, writer.y + 2.8);
    const labelX = MARGIN_X + cardPad + 13;
    if (safeProfile) {
      writer.writeLink(profileLinkRaw, safeProfile, {
        x: labelX,
        maxWidth: CONTENT_W - cardPad * 2 - 13,
        size: 8,
        lineHeight: 4.5,
      });
    } else {
      writer.writeLines(profileLinkRaw, {
        x: labelX,
        maxWidth: CONTENT_W - cardPad * 2 - 13,
        size: 8,
        lineHeight: 4.5,
      });
    }
  }

  writer.y = Math.max(writer.y + 2, infoStartY + boxH + 5);

  // Score & Breakdown
  writer.drawSectionHeading('Resume Score & Breakdown');

  writer.ensureSpace(20);
  const scoreBoxY = writer.y;
  writer.doc.setFillColor(245, 243, 255);
  writer.doc.setDrawColor(221, 214, 254);
  writer.doc.roundedRect(MARGIN_X, scoreBoxY, CONTENT_W, 18, 2.5, 2.5, 'FD');

  writer.setFont('bold', 20);
  writer.setColor(COLORS.purple);
  writer.doc.text(`${resume.score} / 100`, MARGIN_X + 5, scoreBoxY + 11.5);

  writer.setFont('bold', 9.5);
  writer.setColor(COLORS.navy);
  writer.doc.text('Overall Resume Score (calculated in code)', MARGIN_X + 46, scoreBoxY + 7.2);
  writer.drawProgressBar(MARGIN_X + 46, scoreBoxY + 10.2, CONTENT_W - 52, 3.2, resume.score, COLORS.purple);
  writer.y = scoreBoxY + 23;

  const breakdownRows: Array<{ label: string; score: number; max: number; note: string }> = [
    {
      label: 'Role skills',
      score: breakdown.role_skills.score,
      max: breakdown.role_skills.max,
      note: breakdown.role_skills.details,
    },
    {
      label: 'Projects & experience',
      score: breakdown.projects_and_experience.score,
      max: breakdown.projects_and_experience.max,
      note: `Described ${breakdown.projects_and_experience.described.score}/8 · Measurable result ${breakdown.projects_and_experience.measurable_result.score}/7 · Link ${breakdown.projects_and_experience.link.score}/5`,
    },
    {
      label: 'Education',
      score: breakdown.education.score,
      max: breakdown.education.max,
      note: breakdown.education.note,
    },
    {
      label: 'Email contact',
      score: breakdown.contact_email.score,
      max: breakdown.contact_email.max,
      note: breakdown.contact_email.value || 'No email address detected in resume',
    },
    {
      label: 'GitHub / LinkedIn link',
      score: breakdown.profile_link.score,
      max: breakdown.profile_link.max,
      note: breakdown.profile_link.value || 'No GitHub or LinkedIn link detected',
    },
  ];

  for (const row of breakdownRows) {
    writer.setFont('normal', 8);
    const noteLines = wrapTextSafe(writer.doc, row.note, CONTENT_W - 44);
    const rowH = Math.max(10.5, 6 + noteLines.length * 3.8);
    writer.ensureSpace(rowH + 1);

    const ry = writer.y;
    writer.doc.setDrawColor(...COLORS.border);
    writer.doc.setLineWidth(0.2);
    writer.doc.line(MARGIN_X, ry + rowH, MARGIN_X + CONTENT_W, ry + rowH);

    writer.setFont('bold', 9);
    writer.setColor(COLORS.navy);
    writer.doc.text(row.label, MARGIN_X + 2, ry + 4.4);

    writer.setFont('bold', 9);
    writer.setColor(COLORS.purple);
    writer.doc.text(`${row.score} / ${row.max}`, MARGIN_X + CONTENT_W - 2, ry + 4.4, {
      align: 'right',
    });

    writer.setFont('normal', 8);
    writer.setColor(COLORS.muted);
    let ny = ry + 8.1;
    for (const line of noteLines) {
      writer.doc.text(line, MARGIN_X + 2, ny);
      ny += 3.7;
    }
    writer.y += rowH + 0.8;
  }

  writer.addGap(5);

  // Matched Skills with Resume Quotes
  writer.drawSectionHeading(`Matched Skills & Resume Proof (${resume.verified_matches.length})`);
  if (resume.verified_matches.length === 0) {
    writer.writeLines('No role skills were proven by verbatim lines in this resume.', {
      size: 9,
      color: COLORS.muted,
    });
  } else {
    for (const m of resume.verified_matches) {
      const creditLabel =
        m.evidence_type === 'project_or_experience'
          ? 'Project/Exp · 100% credit'
          : 'Listed only · 70% credit';
      writer.setFont('normal', 8.2);
      const quoteLines = wrapTextSafe(writer.doc, `"${m.quote}"`, CONTENT_W - 8);
      const estH = 7.5 + quoteLines.length * 3.8 + 2;

      if (estH < 55) {
        writer.ensureSpace(estH);
      } else {
        writer.ensureSpace(14);
      }

      const startY = writer.y;
      writer.doc.setFillColor(...COLORS.greenBg);
      writer.doc.rect(MARGIN_X, startY, 1.8, Math.min(estH - 1, 14), 'F');

      writer.setFont('bold', 9.2);
      writer.setColor(COLORS.navy);
      writer.doc.text(cleanText(m.skill), MARGIN_X + 4, startY + 4);

      writer.setFont('normal', 7.5);
      writer.setColor(COLORS.greenText);
      writer.doc.text(`${m.tier.toUpperCase()} · ${creditLabel}`, MARGIN_X + CONTENT_W - 1, startY + 4, {
        align: 'right',
      });

      writer.y = startY + 5.8;
      writer.writeLines(`“${m.quote}”`, {
        x: MARGIN_X + 4,
        maxWidth: CONTENT_W - 6,
        size: 8.2,
        color: COLORS.text,
        lineHeight: 3.9,
      });
      writer.addGap(2.8);
    }
  }

  writer.addGap(4);

  // Missing Skills
  const missing = resume.analysis_json.missing_skills;
  writer.drawSectionHeading(`Missing Role Skills (${missing.length})`);
  if (missing.length === 0) {
    writer.writeLines('All rubric skills for this target role are already proven in your resume.', {
      size: 9,
      color: COLORS.greenText,
    });
  } else {
    for (const skill of missing) {
      writer.ensureSpace(6);
      writer.doc.setFillColor(...COLORS.roseText);
      writer.doc.circle(MARGIN_X + 2.2, writer.y + 2.2, 0.9, 'F');
      writer.writeLines(skill, {
        x: MARGIN_X + 5,
        maxWidth: CONTENT_W - 5,
        size: 9,
        color: COLORS.text,
        lineHeight: 4.5,
      });
      writer.addGap(0.8);
    }
  }

  writer.addGap(5);

  // Suggestions
  const detailed = resume.detailed_suggestions ?? [];
  const fallbackSuggestions = resume.analysis_json.suggestions ?? [];
  writer.drawSectionHeading('Suggestions');

  if (detailed.length > 0) {
    detailed.forEach((s, idx) => {
      writer.ensureSpace(14);
      const header = `${idx + 1}. ${cleanText(s.target || 'Suggestion')}`;
      writer.writeLines(header, {
        weight: 'bold',
        size: 9,
        color: COLORS.navy,
        lineHeight: 4.4,
      });
      if (s.quote && s.quote.trim()) {
        writer.writeLines(`Resume line: “${s.quote.trim()}”`, {
          x: MARGIN_X + 4,
          maxWidth: CONTENT_W - 4,
          size: 8,
          color: COLORS.muted,
          lineHeight: 3.8,
        });
      }
      writer.writeLines(s.recommendation, {
        x: MARGIN_X + 4,
        maxWidth: CONTENT_W - 4,
        size: 8.6,
        color: COLORS.text,
        lineHeight: 4.1,
      });
      writer.addGap(2.8);
    });
  } else if (fallbackSuggestions.length > 0) {
    fallbackSuggestions.forEach((s, idx) => {
      writer.writeLines(`${idx + 1}. ${s}`, {
        size: 8.8,
        color: COLORS.text,
        lineHeight: 4.2,
      });
      writer.addGap(1.8);
    });
  } else {
    writer.writeLines('No suggestions saved for this resume.', {
      size: 9,
      color: COLORS.muted,
    });
  }
}

function renderPlanSection(writer: PdfWriter, student: StudentRow, resume: ResumeRow, roadmap: RoadmapRow[]) {
  const sorted = [...roadmap].sort((a, b) => a.week - b.week);
  const doneCount = sorted.filter((w) => w.status === 'done').length;
  const pct = sorted.length > 0 ? Math.round((doneCount / sorted.length) * 100) : 0;

  writer.drawPageBanner(
    'VidyaGuide · Learning Plan',
    `${student.name} · ${resume.analysis_json.target_role} · ${resume.weekly_study_hours || 8} hrs/week`,
  );

  // Progress overview box
  writer.ensureSpace(16);
  const progY = writer.y;
  writer.doc.setFillColor(...COLORS.surface);
  writer.doc.setDrawColor(...COLORS.border);
  writer.doc.roundedRect(MARGIN_X, progY, CONTENT_W, 13, 2.5, 2.5, 'FD');
  writer.setFont('bold', 9);
  writer.setColor(COLORS.navy);
  writer.doc.text(
    `Completion: ${doneCount} of ${sorted.length} weeks done (${pct}%)`,
    MARGIN_X + 4,
    progY + 5.6,
  );
  writer.drawProgressBar(MARGIN_X + 4, progY + 8, CONTENT_W - 8, 2.8, pct, COLORS.purple);
  writer.y = progY + 18;

  if (sorted.length === 0) {
    writer.writeLines('No learning plan weeks are saved yet. Generate a learning plan in the Plan tab first.', {
      size: 9.5,
      color: COLORS.muted,
    });
    return;
  }

  for (const week of sorted) {
    const isDone = week.status === 'done';
    const hasSavedResources = (week.resources && week.resources.length > 0) || Boolean(week.search_phrase);
    const resolved = hasSavedResources
      ? { resources: week.resources ?? [], search_phrase: week.search_phrase }
      : matchTrustedResources(week.topic, 2);

    // Ensure card header stays with at least the first lines
    writer.ensureSpace(28);

    const cardHeaderY = writer.y;
    writer.doc.setFillColor(248, 249, 252);
    writer.doc.setDrawColor(...COLORS.border);
    writer.doc.setLineWidth(0.3);
    writer.doc.roundedRect(MARGIN_X, cardHeaderY, CONTENT_W, 9, 2, 2, 'FD');

    // Done / Pending badge on right
    const badgeLabel = isDone ? 'DONE' : 'PENDING';
    const badgeBg = isDone ? COLORS.greenBg : COLORS.amberBg;
    const badgeFg = isDone ? COLORS.greenText : COLORS.amberText;
    writer.setFont('bold', 7.5);
    const badgeW = writer.doc.getTextWidth(badgeLabel) + 5.2;
    writer.drawBadge(badgeLabel, MARGIN_X + CONTENT_W - badgeW - 2.5, cardHeaderY + 2, badgeBg, badgeFg);

    // Week label + topic (wrapped safely below badge if very long)
    writer.setFont('bold', 9.8);
    writer.setColor(COLORS.navy);
    const titleMaxW = CONTENT_W - badgeW - 22;
    const titleLines = wrapTextSafe(writer.doc, `Week ${week.week}: ${week.topic}`, titleMaxW);
    writer.doc.text(titleLines[0] || `Week ${week.week}`, MARGIN_X + 3.5, cardHeaderY + 5.9);

    writer.y = cardHeaderY + 11.2;

    if (titleLines.length > 1) {
      writer.writeLines(titleLines.slice(1).join(' '), {
        x: MARGIN_X + 3.5,
        maxWidth: CONTENT_W - 7,
        weight: 'bold',
        size: 9.2,
        color: COLORS.navy,
        lineHeight: 4.3,
      });
    }

    writer.writeLines(`Estimated study time: ~${week.estimated_hours} hrs`, {
      x: MARGIN_X + 3.5,
      maxWidth: CONTENT_W - 7,
      size: 7.8,
      color: COLORS.muted,
      lineHeight: 3.8,
    });
    writer.addGap(1.2);

    const drawField = (label: string, value: string | undefined) => {
      if (!value || !value.trim()) return;
      writer.ensureSpace(9);
      writer.writeLines(label, {
        x: MARGIN_X + 3.5,
        maxWidth: CONTENT_W - 7,
        weight: 'bold',
        size: 8.2,
        color: COLORS.purple,
        lineHeight: 3.8,
      });
      writer.writeLines(value, {
        x: MARGIN_X + 3.5,
        maxWidth: CONTENT_W - 7,
        size: 8.5,
        color: COLORS.text,
        lineHeight: 4.0,
      });
      writer.addGap(1.4);
    };

    drawField('Why included', week.why_included);
    drawField('Milestone', week.milestone);
    drawField('Mini project', week.mini_project);

    if (week.tasks && week.tasks.length > 0) {
      writer.ensureSpace(9);
      writer.writeLines('Tasks', {
        x: MARGIN_X + 3.5,
        maxWidth: CONTENT_W - 7,
        weight: 'bold',
        size: 8.2,
        color: COLORS.purple,
        lineHeight: 3.8,
      });
      for (const task of week.tasks) {
        writer.writeLines(`• ${task}`, {
          x: MARGIN_X + 5.5,
          maxWidth: CONTENT_W - 9,
          size: 8.3,
          color: COLORS.text,
          lineHeight: 3.9,
        });
      }
      writer.addGap(1.4);
    }

    // Free trusted resources (clickable) or search phrase fallback
    writer.ensureSpace(9);
    writer.writeLines('Free resources', {
      x: MARGIN_X + 3.5,
      maxWidth: CONTENT_W - 7,
      weight: 'bold',
      size: 8.2,
      color: COLORS.purple,
      lineHeight: 3.8,
    });

    if (resolved.resources.length > 0) {
      for (const r of resolved.resources) {
        writer.writeLink(`${r.title} (${r.provider})`, r.url, {
          x: MARGIN_X + 5.5,
          maxWidth: CONTENT_W - 9,
          size: 8.2,
          weight: 'bold',
          lineHeight: 3.9,
        });
        writer.writeLink(r.url, r.url, {
          x: MARGIN_X + 5.5,
          maxWidth: CONTENT_W - 9,
          size: 7.4,
          lineHeight: 3.5,
        });
        writer.addGap(1.0);
      }
    } else if (resolved.search_phrase) {
      writer.writeLines(`Search phrase (no trusted link matched): ${resolved.search_phrase}`, {
        x: MARGIN_X + 5.5,
        maxWidth: CONTENT_W - 9,
        size: 8.2,
        color: COLORS.muted,
        lineHeight: 3.9,
      });
    } else {
      writer.writeLines('No saved resources for this week.', {
        x: MARGIN_X + 5.5,
        maxWidth: CONTENT_W - 9,
        size: 8.2,
        color: COLORS.muted,
        lineHeight: 3.9,
      });
    }

    writer.addGap(2.5);
    writer.doc.setDrawColor(...COLORS.border);
    writer.doc.setLineWidth(0.2);
    writer.doc.line(MARGIN_X, writer.y, MARGIN_X + CONTENT_W, writer.y);
    writer.addGap(4.5);
  }
}

export async function buildVidyaGuidePdf(input: PdfExportInput): Promise<{ doc: jsPDF; fileName: string }> {
  const fonts = input.fonts ?? (await loadBrowserUnicodeFonts());
  const writer = new PdfWriter(fonts);

  if (input.mode === 'report' || input.mode === 'both') {
    renderReportSection(writer, input.student, input.resume);
  }

  if (input.mode === 'both') {
    writer.newPage();
  }

  if (input.mode === 'plan' || input.mode === 'both') {
    renderPlanSection(writer, input.student, input.resume, input.roadmap);
  }

  writer.stampFooters(input.student.name, input.resume.analysis_json.target_role);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const modeLabel =
    input.mode === 'report' ? 'Report' : input.mode === 'plan' ? 'Learning_Plan' : 'Report_and_Plan';
  const fileName = `VidyaGuide_${slugifyFileName(input.student.name)}_${modeLabel}_${dateStamp}.pdf`;

  return { doc: writer.doc, fileName };
}

export async function downloadVidyaGuidePdf(input: Omit<PdfExportInput, 'fonts'>): Promise<string> {
  const { doc, fileName } = await buildVidyaGuidePdf(input);
  doc.save(fileName);
  return fileName;
}
