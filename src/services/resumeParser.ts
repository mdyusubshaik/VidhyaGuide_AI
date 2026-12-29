import { extractText, getDocumentProxy } from 'unpdf';
import mammoth from 'mammoth';

export const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS = new Set(['pdf', 'docx', 'txt']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'application/octet-stream', // Some browsers send this for .txt or .docx
]);

export function validateResumeFile(
  originalName: string,
  mimeType: string,
  buffer: Buffer,
): { valid: true; kind: 'pdf' | 'docx' | 'txt' } | { valid: false; error: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'The uploaded file is empty.' };
  }
  if (buffer.length > MAX_RESUME_BYTES) {
    return { valid: false, error: 'Resume file exceeds the 5 MB limit.' };
  }

  const ext = originalName.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { valid: false, error: 'Only PDF (.pdf), Word (.docx), and text (.txt) files are accepted.' };
  }

  if (mimeType && !ALLOWED_MIME_TYPES.has(mimeType)) {
    return { valid: false, error: 'Unsupported file type. Please upload a PDF, DOCX, or TXT file.' };
  }

  if (ext === 'pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return { valid: false, error: 'The file does not appear to be a valid PDF document.' };
    }
    return { valid: true, kind: 'pdf' };
  }

  if (ext === 'docx') {
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);

    if (!isZip) {
      return { valid: false, error: 'The file does not appear to be a valid DOCX document.' };
    }
    return { valid: true, kind: 'docx' };
  }

  // TXT validation: reject files containing null bytes (binary disguised as .txt)
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  if (sample.includes(0x00)) {
    return { valid: false, error: 'The text file appears to be binary or corrupted.' };
  }
  return { valid: true, kind: 'txt' };
}

export async function extractResumeText(
  buffer: Buffer,
  kind: 'pdf' | 'docx' | 'txt',
): Promise<string> {
  if (kind === 'txt') {
    return buffer.toString('utf8').replace(/\u0000/g, '').trim();
  }

  if (kind === 'pdf') {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return (text ?? '').replace(/\u0000/g, '').trim();
  }

  const result = await mammoth.extractRawText({ buffer });
  return (result.value ?? '').replace(/\u0000/g, '').trim();
}
