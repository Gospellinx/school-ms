"use client";
import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarCheck,
  Check,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  TriangleAlert,
  UserPlus,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { ErrorNote } from "@/components/ui/feedback";
import { api, useApi } from "@/lib/api";
import type { AgentChangeLogEntry, AgentChangeType, AgentFile, AgentProposal } from "@/lib/types";
import { cn } from "@/lib/utils";

// ------------------------------------------------------------ Attachments

const FILE_ICON: Record<AgentFile["kind"], LucideIcon> = {
  image: ImageIcon,
  pdf: FileText,
  document: FileText,
  spreadsheet: FileSpreadsheet,
  text: FileText,
  audio: Mic,
};

/** One attached file: on the ask box (removable) or under a sent message. */
export function FileChip({ file, onRemove, dark, uploading }: { file: Pick<AgentFile, "fileName" | "kind" | "summary">; onRemove?: () => void; dark?: boolean; uploading?: boolean }) {
  const Icon = uploading ? Loader2 : FILE_ICON[file.kind];
  return (
    <span className={cn("inline-flex max-w-full min-w-0 items-center gap-2 rounded-2xl py-1.5 pr-2 pl-2.5 text-left", dark ? "bg-white/10 text-white" : "bg-brand-50 text-ink ring-1 ring-brand-100")}>
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", dark ? "bg-white/15" : "bg-white text-brand-700")}>
        <Icon className={cn("h-4 w-4", uploading && "animate-spin")} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] leading-tight font-semibold">{file.fileName}</span>
        <span className={cn("block truncate text-[11.5px] leading-tight", dark ? "text-white/70" : "text-muted")}>{uploading ? "Uploading…" : file.summary}</span>
      </span>
      {onRemove ? (
        <button type="button" onClick={onRemove} aria-label={`Remove ${file.fileName}`} className="ml-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink">
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </span>
  );
}

// ------------------------------------------------------------ Voice notes

/** Records a voice note with the microphone. Returns the audio when stopped. */
export function useRecorder() {
  const [state, setState] = React.useState<"idle" | "recording">("idle");
  const [seconds, setSeconds] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const rec = React.useRef<MediaRecorder | null>(null);
  const chunks = React.useRef<Blob[]>([]);
  const done = React.useRef<((b: Blob | null) => void) | null>(null);
  const timer = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const [supported, setSupported] = React.useState(false);

  React.useEffect(() => {
    setSupported(typeof window !== "undefined" && "MediaRecorder" in window && Boolean(navigator.mediaDevices?.getUserMedia));
    return () => {
      if (timer.current) clearInterval(timer.current);
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = chunks.current.length ? new Blob(chunks.current, { type: r.mimeType || "audio/webm" }) : null;
        done.current?.(blob);
        done.current = null;
      };
      rec.current = r;
      r.start(250);
      setSeconds(0);
      timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
      setState("recording");
    } catch {
      setError("Allow the microphone for this site to send voice notes.");
    }
  };

  const finish = (keep: boolean) =>
    new Promise<Blob | null>((resolve) => {
      if (timer.current) clearInterval(timer.current);
      setState("idle");
      if (!rec.current || rec.current.state === "inactive") return resolve(null);
      done.current = keep ? resolve : () => resolve(null);
      rec.current.stop();
    });

  return { supported, state, seconds, error, start, stop: () => finish(true), cancel: () => finish(false) };
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Live dictation in the browser (Chrome, Edge, Safari), used when the school has no speech key. */
type Recognition = { lang: string; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
type RecognitionWindow = { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

export function useDictation(onText: (t: string) => void) {
  const [supported, setSupported] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const rec = React.useRef<Recognition | null>(null);
  React.useEffect(() => {
    const w = window as unknown as RecognitionWindow;
    setSupported(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);
  const toggle = () => {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const w = window as unknown as RecognitionWindow;
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "en-NG";
    r.interimResults = false;
    r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(" "));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };
  return { supported, listening, toggle };
}

/** Reads replies aloud: the school's speech service when it has one, otherwise the browser's own voice. */
export function useSpeaker(mode: "server" | "browser" | undefined) {
  const [speaking, setSpeaking] = React.useState<string | null>(null);
  const audio = React.useRef<HTMLAudioElement | null>(null);
  const stop = React.useCallback(() => {
    audio.current?.pause();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setSpeaking(null);
  }, []);
  React.useEffect(() => stop, [stop]);

  const browserSay = (id: string, text: string) => {
    const synth = window.speechSynthesis;
    if (!synth) return setSpeaking(null);
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    u.voice = voices.find((v) => v.lang === "en-NG") ?? voices.find((v) => v.lang.startsWith("en-GB")) ?? voices.find((v) => v.lang.startsWith("en")) ?? null;
    u.rate = 1;
    u.onend = () => setSpeaking((s) => (s === id ? null : s));
    u.onerror = () => setSpeaking((s) => (s === id ? null : s));
    synth.speak(u);
  };

  const say = async (id: string, markdown: string) => {
    stop();
    const text = markdown
      .replace(/\*\*/g, "")
      .replace(/^\s*-\s+/gm, "")
      .replace(/₦\s?([\d,]+(?:\.\d+)?)/g, "$1 naira");
    setSpeaking(id);
    if (mode === "server") {
      try {
        const res = await fetch("/bff/agent/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
        if (!res.ok) throw new Error();
        const url = URL.createObjectURL(await res.blob());
        const a = new Audio(url);
        audio.current = a;
        a.onended = () => {
          URL.revokeObjectURL(url);
          setSpeaking((s) => (s === id ? null : s));
        };
        await a.play();
        return;
      } catch {
        // Fall back to the browser's voice.
      }
    }
    browserSay(id, text);
  };
  return { speaking, say, stop };
}

// ------------------------------------------------------------ Confirm cards

const CHANGE_ICON: Record<AgentChangeType, LucideIcon> = {
  enter_scores: ClipboardList,
  mark_attendance: CalendarCheck,
  record_payment: Wallet,
  add_students: UserPlus,
};

/** A change LearnPeak AI prepared. Nothing is saved until the user presses confirm. */
export function ProposalCard({ proposal, onChange }: { proposal: AgentProposal; onChange: (p: AgentProposal) => void }) {
  const [busy, setBusy] = React.useState<"confirm" | "cancel" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const Icon = CHANGE_ICON[proposal.type];
  const decide = async (what: "confirm" | "cancel") => {
    setBusy(what);
    setError(null);
    try {
      onChange(await api<AgentProposal>(`agent/actions/${proposal.id}/${what}`, { method: "POST" }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const open = proposal.status === "proposed";

  return (
    <div className="mt-3 overflow-hidden rounded-2xl bg-white ring-1 ring-brand-200">
      <div className="flex items-start gap-3 border-b border-brand-100 bg-brand-50 px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-brand-700 uppercase">{open ? "Check before saving" : "Change"}</p>
          <p className="text-[15px] leading-snug font-semibold">{proposal.title}</p>
        </div>
      </div>
      <ul className="flex flex-col gap-1 px-4 py-3 text-sm">
        {proposal.lines.map((l) => (
          <li key={l} className="flex gap-2">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-300" />
            <span className="min-w-0">{l}</span>
          </li>
        ))}
      </ul>
      {open && proposal.warnings.length ? (
        <div className="mx-4 mb-3 flex flex-col gap-1 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
          {proposal.warnings.map((w) => (
            <p key={w} className="flex gap-2">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
            </p>
          ))}
        </div>
      ) : null}
      {error ? <ErrorNote className="mx-4 mb-3">{error}</ErrorNote> : null}
      <div className="flex flex-wrap items-center gap-2 border-t border-line/70 px-4 py-3">
        {open ? (
          <>
            <button
              onClick={() => decide("confirm")}
              disabled={busy !== null}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {busy === "confirm" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {proposal.confirmLabel}
            </button>
            <button onClick={() => decide("cancel")} disabled={busy !== null} className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-muted ring-1 ring-line hover:bg-canvas disabled:opacity-60">
              Cancel
            </button>
            <span className="text-xs text-muted">Nothing is saved until you confirm.</span>
          </>
        ) : (
          <>
            <span className={cn("inline-flex items-center gap-2 text-sm font-semibold", proposal.status === "done" ? "text-orchid-600" : proposal.status === "failed" ? "text-rose-600" : "text-muted")}>
              {proposal.status === "done" ? <Check className="h-4 w-4" /> : proposal.status === "failed" ? <TriangleAlert className="h-4 w-4" /> : <X className="h-4 w-4" />}
              {proposal.outcome}
            </span>
            {proposal.href ? (
              <Link href={proposal.href} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-50 px-3.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
                Open <ArrowUpRight className="h-4 w-4" />
              </Link>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ Change log

const STATUS_STYLE: Record<AgentProposal["status"], string> = {
  done: "bg-orchid-100 text-orchid-600",
  proposed: "bg-brand-50 text-brand-700",
  cancelled: "bg-canvas text-muted",
  failed: "bg-rose-50 text-rose-700",
};
const STATUS_LABEL: Record<AgentProposal["status"], string> = { done: "Saved", proposed: "Not confirmed", cancelled: "Cancelled", failed: "Failed" };

/** Every change made through LearnPeak AI: who asked, what it was and when it was confirmed. */
export function ChangeLog({ open, onClose, leadership }: { open: boolean; onClose: () => void; leadership: boolean }) {
  const { data, error } = useApi<AgentChangeLogEntry[]>(open ? "agent/actions" : null);
  return (
    <Dialog open={open} onClose={onClose} title="Changes made with LearnPeak AI" subtitle={leadership ? "Everyone’s, newest first. Each was confirmed by the person named." : "Yours, newest first."} wide>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {!data && !error ? <p className="text-sm text-muted">Loading…</p> : null}
      {data && data.length === 0 ? <p className="text-sm text-muted">No changes yet. Ask LearnPeak AI to enter scores, mark a register{leadership ? ", record a payment or add students" : ""}, and they will show here.</p> : null}
      <ul className="flex flex-col divide-y divide-line">
        {data?.map((a) => {
          const Icon = CHANGE_ICON[a.type];
          return (
            <li key={a.id} className="flex items-start gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{a.title}</p>
                <p className="text-xs text-muted">
                  {a.by} · {new Date(a.decidedAt ?? a.createdAt).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  {a.outcome ? ` · ${a.outcome}` : ""}
                </p>
              </div>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold", STATUS_STYLE[a.status])}>{STATUS_LABEL[a.status]}</span>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
