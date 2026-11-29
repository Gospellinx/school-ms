import { parseCsv } from '../common/csv';
import { extractText } from '../knowledge/extract';

export type AgentFileKind = 'image' | 'pdf' | 'document' | 'spreadsheet' | 'text' | 'audio';

/** Largest file someone can give LearnPeak AI in chat. Photos are shrunk in the browser first. */
export const AGENT_FILE_MAX_BYTES = 10 * 1024 * 1024;
/** Rows of a spreadsheet kept and shown to the AI: a big class list or a whole score sheet. */
export const MAX_TABLE_ROWS = 500;
/** Characters of a document's text sent to the AI with a question. */
export const MAX_TEXT_CHARS = 30_000;

const BY_MIME: Record<string, AgentFileKind> = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'document',
  'text/csv': 'spreadsheet',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'spreadsheet',
  'text/plain': 'text',
  'text/markdown': 'text',
  'audio/webm': 'audio',
  'audio/ogg': 'audio',
  'audio/mp4': 'audio',
  'audio/mpeg': 'audio',
  'audio/wav': 'audio',
  'audio/x-m4a': 'audio',
  'audio/aac': 'audio',
};

const BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  md: 'text/markdown',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  aac: 'audio/aac',
};

/** What the file is, from the type the browser gave or (often on phones) the file name. */
export function detectFile(fileName: string, given?: string): { mimeType: string; kind: AgentFileKind } | null {
  // Browsers add codecs, e.g. "audio/webm;codecs=opus".
  const base = (given ?? '').split(';')[0].trim().toLowerCase();
  if (BY_MIME[base]) return { mimeType: base, kind: BY_MIME[base] };
  // Excel on Windows often uploads CSV as this.
  if (base === 'application/vnd.ms-excel' && fileName.toLowerCase().endsWith('.csv')) return { mimeType: 'text/csv', kind: 'spreadsheet' };
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  const mime = BY_EXT[ext];
  return mime ? { mimeType: mime, kind: BY_MIME[mime] } : null;
}

export const ACCEPTED_FILES = 'Photos (JPG, PNG), PDF, Word (.docx), Excel (.xlsx), CSV or text files';

export interface ReadFile {
  text: string | null;
  table: string[][] | null;
  /** A scan or a photo: only AI (vision) can read it. */
  needsAi: boolean;
}

const cell = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
};

function tidyTable(rows: string[][]): string[][] {
  const kept = rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
  // Drop columns that are empty all the way down (common in exported sheets).
  const width = Math.max(0, ...kept.map((r) => r.length));
  const used = Array.from({ length: width }, (_, i) => kept.some((r) => (r[i] ?? '') !== ''));
  return kept.slice(0, MAX_TABLE_ROWS + 1).map((r) => used.map((u, i) => (u ? (r[i] ?? '') : null)).filter((c): c is string => c !== null));
}

/** Reads what it can without AI: a spreadsheet's rows, a document's text. */
export async function readAgentFile(data: Buffer, mimeType: string, kind: AgentFileKind): Promise<ReadFile> {
  if (kind === 'spreadsheet') {
    if (mimeType === 'text/csv') return { text: null, table: tidyTable(parseCsv(data.toString('utf8').replace(/^﻿/, ''))), needsAi: false };
    const { readSheet } = await import('read-excel-file/node');
    const sheet = await readSheet(data);
    return { text: null, table: tidyTable(sheet.map((r) => r.map(cell))), needsAi: false };
  }
  if (kind === 'image') return { text: null, table: null, needsAi: true };
  if (kind === 'audio') return { text: null, table: null, needsAi: false };
  const read = await extractText(data, mimeType);
  if (read.kind === 'needs_ai') return { text: null, table: null, needsAi: true };
  const text = read.sections
    .map((s) => (s.locator ? `[${s.locator}]\n${s.text}` : s.text))
    .join('\n\n')
    .trim();
  return { text, table: null, needsAi: false };
}

/** One line about the file for the chat, e.g. "Spreadsheet · 24 rows · Name, CA 1, Exam". */
export function describeFile(f: { kind: AgentFileKind; table: string[][] | null; text: string | null }): string {
  if (f.kind === 'spreadsheet' && f.table) {
    const [head = [], ...body] = f.table;
    const cols = head.slice(0, 6).join(', ') + (head.length > 6 ? ', …' : '');
    return `Spreadsheet · ${body.length} row${body.length === 1 ? '' : 's'}${cols ? ` · ${cols}` : ''}`;
  }
  if (f.kind === 'image') return 'Photo';
  if (f.kind === 'audio') return 'Voice note';
  const words = f.text ? f.text.split(/\s+/).filter(Boolean).length : 0;
  const label = f.kind === 'pdf' ? 'PDF' : f.kind === 'document' ? 'Word document' : 'Text';
  return words ? `${label} · about ${words.toLocaleString('en-NG')} words` : `${label} · scanned, needs AI to read`;
}

/** A table as CSV text, for the AI to read. */
export function tableAsCsv(table: string[][]): string {
  const q = (c: string) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return table.map((r) => r.map(q).join(',')).join('\n');
}
