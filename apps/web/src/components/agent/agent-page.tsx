"use client";
import * as React from "react";
import Link from "next/link";
import {
  ArrowUp,
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  HandCoins,
  Library,
  Lightbulb,
  ListChecks,
  MessageSquare,
  LayoutDashboard,
  Mic,
  MonitorCheck,
  NotebookPen,
  PenLine,
  School,
  SquarePen,
  Sunrise,
  Target,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Bot, Database, History, Loader2, Paperclip, Square, Trash2, Volume2, VolumeX } from "lucide-react";
import { Markdown } from "@/components/ui/markdown";
import { ErrorNote } from "@/components/ui/feedback";
import { shrink } from "@/components/pages/snap-scores";
import { api, apiUpload, useApi } from "@/lib/api";
import type { AgentFile, AgentHome, AgentPortal, AgentProposal, AgentReply } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChangeLog, clock, FileChip, ProposalCard, useDictation, useRecorder, useSpeaker } from "./agent-parts";
import { Robot, RobotAvatar } from "./robot";

// ------------------------------------------------------------ What each role sees

interface StartCard {
  title: string;
  tag: string;
  prompt: string;
  icon: LucideIcon;
  tone: string;
}
interface Chip {
  label: string;
  prompt: string;
  icon: LucideIcon;
}

const TONES = {
  sun: "bg-peak-500",
  brand: "bg-brand-600",
  sky: "bg-orchid-400",
};

const ROLE: Record<AgentPortal, { who: string; cards: StartCard[]; chips: Chip[] }> = {
  admin: {
    who: "School leadership",
    cards: [
      { title: "See who owes fees and how much is still outstanding this term", tag: "Fee recovery", prompt: "Who owes the most fees?", icon: HandCoins, tone: TONES.sun },
      { title: "Find students at risk before WAEC, NECO and BECE, while there is time", tag: "Exam forecast", prompt: "Who is at risk in WAEC?", icon: Target, tone: TONES.brand },
      { title: "Get today’s brief: registers, payments and what needs your attention", tag: "Daily brief", prompt: "Give me today’s summary", icon: Sunrise, tone: TONES.sky },
    ],
    chips: [
      { label: "Registers", prompt: "Which classes have not marked the register?", icon: CalendarCheck },
      { label: "Score sheets", prompt: "Which score sheets are not finished?", icon: ClipboardList },
      { label: "Results", prompt: "How many classes have their results published?", icon: FileText },
      { label: "Message parents", prompt: "How many messages went to parents this week?", icon: MessageSquare },
    ],
  },
  teacher: {
    who: "Teacher",
    cards: [
      { title: "Plan your next lesson from the scheme of work in minutes", tag: "Lesson plans", prompt: "Help me plan my next lesson", icon: NotebookPen, tone: TONES.sun },
      { title: "See which score sheets are still waiting for your marks", tag: "Score entry", prompt: "Which score sheets are left?", icon: ClipboardList, tone: TONES.brand },
      { title: "Spot the students who need extra help before the exam", tag: "Students to watch", prompt: "Which of my students need help?", icon: TrendingUp, tone: TONES.sky },
    ],
    chips: [
      { label: "Who was absent?", prompt: "Who was absent today?", icon: CalendarCheck },
      { label: "Set a CBT test", prompt: "How many CBT tests do I have open?", icon: MonitorCheck },
      { label: "Mark scripts", prompt: "Help me mark written answers with a marking scheme", icon: PenLine },
      { label: "Report remarks", prompt: "Help me write report card remarks for my class", icon: FileText },
    ],
  },
  student: {
    who: "Student",
    cards: [
      { title: "Explain any topic in simple words, one step at a time", tag: "Learn", prompt: "Explain a topic I find hard, step by step", icon: Lightbulb, tone: TONES.sun },
      { title: "Check how ready you are for WAEC, NECO, JAMB or BECE", tag: "Exam prep", prompt: "How ready am I for my exam?", icon: Target, tone: TONES.brand },
      { title: "Plan your week so you cover the topics you keep missing", tag: "Study plan", prompt: "Help me make a study plan for this week", icon: CalendarDays, tone: TONES.sky },
    ],
    chips: [
      { label: "My CBT tests", prompt: "Do I have any CBT tests?", icon: MonitorCheck },
      { label: "My results", prompt: "How did I do last term?", icon: FileText },
      { label: "Quiz me", prompt: "Quiz me on my weakest topic", icon: ListChecks },
      { label: "Weak topics", prompt: "Which topics should I revise first?", icon: Lightbulb },
    ],
  },
  parent: {
    who: "Parent",
    cards: [
      { title: "See how your child did in their latest result", tag: "Progress", prompt: "How did my child do last term?", icon: FileText, tone: TONES.sun },
      { title: "Check your fee balance and pay safely from your phone", tag: "Fees", prompt: "How much do I owe in fees?", icon: Wallet, tone: TONES.brand },
      { title: "Know if your child is on track for WAEC, BECE or JAMB", tag: "Exam readiness", prompt: "Is my child ready for the exam?", icon: Target, tone: TONES.sky },
    ],
    chips: [
      { label: "Attendance", prompt: "Is my child coming to school?", icon: CalendarCheck },
      { label: "Fee balance", prompt: "How much do I owe in fees?", icon: Wallet },
      { label: "Latest results", prompt: "How did my child do last term?", icon: FileText },
      { label: "Help at home", prompt: "How can I help my child at home?", icon: Lightbulb },
    ],
  },
  "super-admin": {
    who: "LearnPeak team",
    cards: [
      { title: "An overview of every school on LearnPeak, with headline numbers", tag: "Schools", prompt: "Give me a platform summary", icon: School, tone: TONES.sun },
      { title: "See which schools have not connected Paystack yet", tag: "Payments", prompt: "Which schools have not connected Paystack?", icon: CreditCard, tone: TONES.brand },
      { title: "Check question bank coverage for WAEC, NECO, JAMB and BECE", tag: "Question bank", prompt: "How big is the question bank?", icon: Library, tone: TONES.sky },
    ],
    chips: [
      { label: "Biggest schools", prompt: "Which school has the most students?", icon: Users },
      { label: "Fees collected", prompt: "How much in fees has gone through LearnPeak?", icon: Wallet },
      { label: "Billing", prompt: "What is the billing status?", icon: CreditCard },
      { label: "Summary", prompt: "Give me a platform summary", icon: LayoutDashboard },
    ],
  },
};

// ------------------------------------------------------------ Conversation state

type ChipFile = Pick<AgentFile, "id" | "fileName" | "kind" | "summary">;

interface Turn {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions?: AgentReply["actions"];
  followUps?: string[];
  source?: AgentReply["source"];
  proposals?: AgentProposal[];
  /** Files attached to this question. */
  files?: ChipFile[];
  /** The question was a voice note (text is its transcript). */
  voice?: boolean;
  failed?: boolean;
}

interface Pending {
  key: string;
  fileName: string;
  kind: AgentFile["kind"];
  file?: ChipFile;
  error?: string;
}

const storageKey = (portal: AgentPortal, name: string) => `linx-ai:${portal}:${name}`;
const READ_ALOUD_KEY = "linx-ai:read-aloud";

function loadTurns(key: string): Turn[] {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Turn[]) : [];
  } catch {
    return [];
  }
}

function saveTurns(key: string, turns: Turn[]) {
  try {
    if (turns.length) sessionStorage.setItem(key, JSON.stringify(turns.slice(-30)));
    else sessionStorage.removeItem(key);
  } catch {
    // Private browsing or storage full: the chat still works, it just isn't kept.
  }
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function longDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

/** What a file is, from its name, before the server has read it. */
function guessKind(name: string): AgentFile["kind"] {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (["jpg", "jpeg", "png", "webp", "heic"].includes(ext)) return "image";
  if (ext === "pdf") return "pdf";
  if (["csv", "xlsx"].includes(ext)) return "spreadsheet";
  if (ext === "docx") return "document";
  return "text";
}

const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.csv,.txt,.md,image/*";

// ------------------------------------------------------------ Page

export function AgentPage({ portal }: { portal: AgentPortal }) {
  const { data: home, error } = useApi<AgentHome>("agent");
  const cfg = ROLE[portal];
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [draft, setDraft] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [pending, setPending] = React.useState<Pending[]>([]);
  const [readAloud, setReadAloud] = React.useState(false);
  const [logOpen, setLogOpen] = React.useState(false);
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const [transcribing, setTranscribing] = React.useState(false);
  const key = home ? storageKey(portal, home.name) : null;
  const endRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const pickRef = React.useRef<HTMLInputElement>(null);
  const dictation = useDictation((t) => setDraft((d) => (d ? `${d} ${t}` : t)));
  const recorder = useRecorder();
  const speaker = useSpeaker(home?.voice.speak);
  const canFiles = Boolean(home?.files);
  const serverVoice = home?.voice.transcribe === "server" && recorder.supported;
  const canChange = (home?.canChange.length ?? 0) > 0;

  React.useEffect(() => {
    if (key) setTurns(loadTurns(key));
  }, [key]);
  React.useEffect(() => {
    if (key) saveTurns(key, turns.filter((t) => !t.failed));
  }, [key, turns]);
  React.useEffect(() => {
    if (turns.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, busy]);
  React.useEffect(() => {
    try {
      setReadAloud(localStorage.getItem(READ_ALOUD_KEY) === "1");
    } catch {
      // No storage: replies are not read aloud unless switched on.
    }
  }, []);

  // Grow the box with what is typed, up to about five lines.
  React.useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  function toggleReadAloud() {
    const next = !readAloud;
    setReadAloud(next);
    if (!next) speaker.stop();
    try {
      localStorage.setItem(READ_ALOUD_KEY, next ? "1" : "0");
    } catch {
      // Not kept between visits.
    }
  }

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const room = 5 - pending.length;
    for (const f of Array.from(list).slice(0, Math.max(0, room))) {
      const k = `${f.name}-${f.size}-${Date.now()}`;
      setPending((p) => [...p, { key: k, fileName: f.name, kind: guessKind(f.name) }]);
      try {
        if (home?.files && f.size > home.files.maxBytes * (f.type.startsWith("image/") ? 4 : 1)) throw new Error(`${f.name} is too large. Files can be up to ${Math.round(home.files.maxBytes / 1024 / 1024)} MB.`);
        const isPhoto = f.type.startsWith("image/");
        const body = isPhoto ? await shrink(f) : f;
        const name = isPhoto ? f.name.replace(/\.(heic|png|webp|jpeg)$/i, ".jpg") : f.name;
        const saved = await apiUpload<AgentFile>("agent/files", body, { fileName: name, mimeType: isPhoto ? "image/jpeg" : f.type || undefined });
        setPending((p) => p.map((x) => (x.key === k ? { ...x, file: saved, kind: saved.kind } : x)));
      } catch (e) {
        setPending((p) => p.map((x) => (x.key === k ? { ...x, error: (e as Error).message } : x)));
      }
    }
    if (pickRef.current) pickRef.current.value = "";
  }

  async function send(text: string, opts: { voice?: boolean } = {}) {
    const message = text.trim();
    if (!message || busy || pending.some((p) => !p.file && !p.error)) return;
    const attached = pending.filter((p) => p.file).map((p) => p.file!);
    // A follow-up ("now enter them") still sees the file from the last question that had one.
    const lastWithFiles = [...turns].reverse().find((t) => t.role === "user" && t.files?.length);
    const fileIds = (attached.length ? attached : (lastWithFiles?.files ?? [])).map((f) => f.id);
    const history = turns.filter((t) => !t.failed).map((t) => ({ role: t.role, text: t.text }));
    const mine: Turn = { id: `u${Date.now()}`, role: "user", text: message, files: attached.length ? attached : undefined, voice: opts.voice };
    setTurns((ts) => [...ts, mine]);
    setDraft("");
    setPending([]);
    setBusy(true);
    try {
      const r = await api<AgentReply>("agent/chat", { method: "POST", body: { message, history, fileIds } });
      const id = `a${Date.now()}`;
      setTurns((ts) => [...ts, { id, role: "assistant", text: r.reply, actions: r.actions, followUps: r.followUps, source: r.source, proposals: r.proposals }]);
      if (readAloud || opts.voice) void speaker.say(id, r.reply);
    } catch (e) {
      setTurns((ts) => [...ts, { id: `e${Date.now()}`, role: "assistant", text: (e as Error).message, failed: true }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function finishVoiceNote() {
    const blob = await recorder.stop();
    if (!blob) return;
    setTranscribing(true);
    setVoiceError(null);
    try {
      const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
      const r = await apiUpload<{ fileId: string; text: string }>("agent/voice", blob, { mimeType: blob.type, fileName: `voice-note.${ext}` });
      await send(r.text, { voice: true });
    } catch (e) {
      setVoiceError((e as Error).message);
    } finally {
      setTranscribing(false);
    }
  }

  function updateProposal(turnId: string, p: AgentProposal) {
    setTurns((ts) => ts.map((t) => (t.id === turnId ? { ...t, proposals: t.proposals?.map((x) => (x.id === p.id ? p : x)) } : t)));
  }

  const chatting = turns.length > 0;
  const bubble = home?.highlights[0]?.text ?? "Hey there! Need a hand today?";
  const uploading = pending.some((p) => !p.file && !p.error);
  const recording = recorder.state === "recording";

  return (
    <div className="relative -mx-1 overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_80px_-40px_rgba(15,26,36,0.25)] ring-1 ring-white sm:mx-0 lg:rounded-[2.25rem]">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-brand-50" />

      <div className="relative flex min-h-[calc(100dvh-7rem)] flex-col px-4 py-4 sm:px-8 sm:py-6 lg:px-10">
        {/* Top bar */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-line">
              <Bot className="h-4 w-4 text-brand-600" />
            </span>
            <span className="truncate">
              LearnPeak AI <span className="hidden text-muted sm:inline">· {cfg.who}</span>
            </span>
          </div>
          <p className="hidden flex-1 text-center text-sm font-semibold md:block">{home ? longDate(home.today) : ""}</p>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2 md:ml-0">
            {home ? (
              <button
                onClick={toggleReadAloud}
                aria-pressed={readAloud}
                aria-label={readAloud ? "Stop reading replies aloud" : "Read replies aloud"}
                title={readAloud ? "Replies are read aloud" : "Read replies aloud"}
                className={cn("flex h-10 w-10 items-center justify-center rounded-full shadow-sm ring-1 transition", readAloud ? "bg-brand-600 text-white ring-brand-600" : "bg-white ring-line hover:bg-canvas")}
              >
                {readAloud ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            ) : null}
            {canChange ? (
              <button
                onClick={() => setLogOpen(true)}
                aria-label="Changes made with LearnPeak AI"
                className="flex h-10 items-center gap-2 rounded-full bg-white px-3 text-sm font-semibold whitespace-nowrap shadow-sm ring-1 ring-line hover:bg-canvas"
              >
                <History className="h-4 w-4" /> <span className="hidden lg:inline">Changes</span>
              </button>
            ) : null}
            {chatting ? (
              <button
                onClick={() => {
                  speaker.stop();
                  setTurns([]);
                }}
                aria-label="New chat"
                className="flex h-10 items-center gap-2 rounded-full bg-white px-3 text-sm font-semibold whitespace-nowrap shadow-sm ring-1 ring-line hover:bg-canvas sm:px-4"
              >
                <SquarePen className="h-4 w-4" /> <span className="hidden sm:inline">New chat</span>
              </button>
            ) : null}
            {home ? (
              <span
                title={
                  home.mode === "practice"
                    ? "Answers come straight from your school’s records. Full AI answers switch on once the school adds its AI key."
                    : "Claude writes the answers from your school’s records."
                }
                className="flex h-10 items-center gap-2 rounded-full bg-ink px-3.5 text-sm font-semibold whitespace-nowrap text-white sm:px-4"
              >
                <span className={cn("h-2 w-2 rounded-full", home.mode === "practice" ? "bg-amber-400" : "bg-orchid-400")} />
                {home.mode === "practice" ? (
                  <>
                    Practice<span className="hidden sm:inline"> mode</span>
                  </>
                ) : home.allowance ? (
                  <>
                    AI on<span className="hidden sm:inline"> · {home.allowance.usedPct}% used</span>
                  </>
                ) : (
                  "AI on"
                )}
              </span>
            ) : null}
          </div>
        </div>

        {error ? <ErrorNote className="mx-auto mt-10 max-w-md">{error}</ErrorNote> : null}

        {/* Welcome, or the conversation */}
        {!chatting ? (
          <div className="mx-auto mt-6 w-full max-w-[60rem] sm:mt-14">
            {/* Phones: the mascot and its message sit above the greeting */}
            <div className="mb-4 flex items-end gap-2 sm:hidden">
              <Robot className="h-[76px] w-[82px] shrink-0" waving={false} />
              <div className="mb-3 rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[13px] leading-snug font-medium shadow-lg shadow-brand-900/10">
                {home?.highlights[0]?.href ? <Link href={home.highlights[0].href}>{bubble}</Link> : bubble}
              </div>
            </div>
            <div className="relative flex items-end justify-between gap-4">
              <h1 className="text-[1.9rem] leading-[1.12] font-bold tracking-tight sm:text-[2.6rem] lg:text-[2.9rem]">
                <span className="text-muted/80">{greeting()}, {home?.firstName ?? "…"}.</span>
                <br />
                Ready to get things done?
              </h1>
              {/* Mascot peeking over the right-hand card, with what it wants to tell you */}
              <div className="relative hidden shrink-0 sm:block sm:w-[200px] lg:mr-10">
                <div className="absolute -top-8 right-[-0.5rem] z-10 max-w-[210px] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[13px] leading-snug font-medium shadow-lg shadow-brand-900/10 lg:right-[-3rem]">
                  {home?.highlights[0]?.href ? (
                    <Link href={home.highlights[0].href} className="hover:text-brand-700">
                      {bubble}
                    </Link>
                  ) : (
                    bubble
                  )}
                </div>
                <Robot className="relative top-3 mx-auto -mb-6 h-[150px] w-[160px] lg:h-[165px] lg:w-[176px]" />
              </div>
            </div>

            <div className="relative z-[1] mt-6 grid gap-3 sm:mt-0 sm:grid-cols-3 sm:gap-4">
              {cfg.cards.map((c) => (
                <button
                  key={c.tag}
                  onClick={() => send(c.prompt)}
                  className="group flex flex-col items-start gap-3 rounded-3xl bg-white/95 p-5 text-left shadow-[0_10px_30px_-18px_rgba(22,21,28,0.35)] ring-1 ring-white transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgba(15,26,36,0.3)] focus-visible:outline-2 focus-visible:outline-brand-500 sm:min-h-[14.5rem] sm:p-6"
                >
                  <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl text-white", c.tone)}>
                    <c.icon className="h-5 w-5" strokeWidth={2.2} />
                  </span>
                  <span className="text-[1.05rem] leading-snug font-semibold sm:mt-auto sm:text-[1.2rem]">{c.title}</span>
                  <span className="flex w-full items-center justify-between text-sm text-muted">
                    {c.tag}
                    <ArrowUpRight className="h-4 w-4 opacity-0 transition group-hover:opacity-100" />
                  </span>
                </button>
              ))}
            </div>

            {canChange || canFiles ? (
              <p className="mt-4 flex items-start gap-2 text-[13px] text-muted">
                <Paperclip className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {canChange
                  ? `Attach a score sheet, class list or photo, or send a voice note. LearnPeak AI can ${portal === "admin" ? "enter scores, mark registers, record payments and add students" : "enter scores and mark registers"}, and nothing is saved until you confirm.`
                  : "Attach a photo, PDF or document, or send a voice note, and LearnPeak AI will read it with you."}
              </p>
            ) : null}

            {home && home.highlights.length > 1 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {home.highlights.slice(1).map((h) => (
                  <Link key={h.text} href={h.href ?? "#"} className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-medium text-ink ring-1 ring-white hover:bg-white">
                    {h.text}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mx-auto mt-6 flex w-full max-w-3xl flex-1 flex-col gap-5 pb-4" aria-live="polite">
            {turns.map((t, i) =>
              t.role === "user" ? (
                <div key={t.id} className="ml-auto flex max-w-[85%] flex-col items-end gap-2">
                  <div className="rounded-3xl rounded-br-lg bg-ink px-4 py-3 text-[15px] leading-relaxed text-white">
                    {t.voice ? (
                      <span className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold tracking-wide text-white/70 uppercase">
                        <Mic className="h-3.5 w-3.5" /> Voice note
                      </span>
                    ) : null}
                    {t.text}
                  </div>
                  {t.files?.length ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      {t.files.map((f) => (
                        <FileChip key={f.id} file={f} />
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div key={t.id} className="flex max-w-[95%] items-start gap-3">
                  <RobotAvatar />
                  <div className="min-w-0 flex-1">
                    <div className={cn("rounded-3xl rounded-tl-lg px-4 py-3.5 shadow-sm", t.failed ? "bg-rose-50 text-rose-700" : "bg-white")}>
                      <Markdown text={t.text} className="flex flex-col gap-2 text-[15px] leading-relaxed" />
                      {t.proposals?.map((p) => (
                        <ProposalCard key={p.id} proposal={p} onChange={(next) => updateProposal(t.id, next)} />
                      ))}
                      {t.actions?.length ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {t.actions.map((a) => (
                            <Link key={a.href} href={a.href} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-50 px-3.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
                              {a.label} <ArrowUpRight className="h-4 w-4" />
                            </Link>
                          ))}
                        </div>
                      ) : null}
                      {!t.failed ? (
                        <button
                          onClick={() => (speaker.speaking === t.id ? speaker.stop() : speaker.say(t.id, t.text))}
                          className="mt-2 -ml-1.5 inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-[12.5px] font-medium text-muted hover:bg-canvas hover:text-ink"
                          aria-label={speaker.speaking === t.id ? "Stop reading" : "Read this reply aloud"}
                        >
                          {speaker.speaking === t.id ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                          {speaker.speaking === t.id ? "Stop" : "Listen"}
                        </button>
                      ) : null}
                    </div>
                    {i === turns.length - 1 && !busy && t.followUps?.length ? (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {t.followUps.map((f) => (
                          <button key={f} onClick={() => send(f)} className="rounded-full bg-white/70 px-3.5 py-2 text-left text-[13px] font-medium ring-1 ring-white hover:bg-white">
                            {f}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ),
            )}
            {busy ? (
              <div className="flex items-center gap-3">
                <RobotAvatar />
                <span className="flex h-11 items-center gap-1.5 rounded-3xl rounded-tl-lg bg-white px-4 shadow-sm" aria-label="LearnPeak AI is thinking">
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="linx-dot h-2 w-2 rounded-full bg-brand-400" style={{ animationDelay: `${d * 0.15}s` }} />
                  ))}
                </span>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>
        )}

        {/* Ask box */}
        <div className={cn("sticky bottom-3 z-10 mx-auto mt-8 w-full max-w-3xl", chatting ? "" : "sm:mt-auto sm:pt-10")}>
          <div className="rounded-[1.75rem] bg-white/70 p-1.5 shadow-[0_20px_50px_-30px_rgba(22,21,28,0.45)] ring-1 ring-white backdrop-blur">
            <div className="flex items-center justify-between gap-3 px-3 pt-1.5 pb-2 text-[13px] text-muted">
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <Database className="h-3.5 w-3.5 shrink-0" />
                {home?.mode === "practice" ? "Answers from your school’s live records" : "Knows your school’s live records"}
              </span>
              <span className="hidden shrink-0 sm:inline">{canChange ? "You confirm every change" : "LearnPeak AI"}</span>
            </div>
            <div className="rounded-3xl bg-white p-3 shadow-sm sm:p-4">
              {pending.length ? (
                <div className="mb-2.5 flex flex-wrap gap-2">
                  {pending.map((p) =>
                    p.error ? (
                      <span key={p.key} className="inline-flex max-w-full items-center gap-2 rounded-2xl bg-rose-50 py-1.5 pr-2 pl-3 text-[13px] text-rose-700">
                        <span className="min-w-0 truncate">{p.error}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setPending((x) => x.filter((y) => y.key !== p.key))} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-white">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ) : (
                      <FileChip
                        key={p.key}
                        file={p.file ?? { fileName: p.fileName, kind: p.kind, summary: "" }}
                        uploading={!p.file}
                        onRemove={() => setPending((x) => x.filter((y) => y.key !== p.key))}
                      />
                    ),
                  )}
                </div>
              ) : null}
              {voiceError || recorder.error ? <ErrorNote className="mb-2.5">{voiceError ?? recorder.error}</ErrorNote> : null}

              {recording || transcribing ? (
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => void recorder.cancel()} disabled={transcribing} aria-label="Discard voice note" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted ring-1 ring-line hover:bg-canvas disabled:opacity-40">
                    <Trash2 className="h-5 w-5" />
                  </button>
                  <div className="flex min-h-11 flex-1 items-center gap-3 rounded-full bg-rose-50 px-4 text-[15px] font-medium text-rose-700">
                    {transcribing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Listening to your voice note…
                      </>
                    ) : (
                      <>
                        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" /> Recording {clock(recorder.seconds)}
                        <span className="hidden text-rose-700/70 sm:inline">· tap send when you finish</span>
                      </>
                    )}
                  </div>
                  <button type="button" onClick={() => void finishVoiceNote()} disabled={transcribing} aria-label="Send voice note" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-white hover:bg-brand-700 disabled:opacity-40">
                    <ArrowUp className="h-5 w-5" />
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send(draft);
                  }}
                  className="flex items-end gap-2"
                >
                  {canFiles ? (
                    <>
                      <input ref={pickRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => void addFiles(e.target.files)} aria-hidden tabIndex={-1} />
                      <button
                        type="button"
                        onClick={() => pickRef.current?.click()}
                        disabled={pending.length >= 5}
                        aria-label="Attach a file"
                        title={home?.files?.accept}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink ring-1 ring-line transition hover:bg-canvas disabled:opacity-40"
                      >
                        <Paperclip className="h-5 w-5" />
                      </button>
                    </>
                  ) : null}
                  <label htmlFor="linx-ask" className="sr-only">
                    Ask LearnPeak AI
                  </label>
                  <textarea
                    id="linx-ask"
                    ref={inputRef}
                    rows={1}
                    value={draft}
                    maxLength={1000}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void send(draft);
                      }
                    }}
                    onPaste={(e) => {
                      if (canFiles && e.clipboardData.files.length) {
                        e.preventDefault();
                        void addFiles(e.clipboardData.files);
                      }
                    }}
                    placeholder={pending.length ? "Say what to do with it…" : "Ask LearnPeak AI anything…"}
                    className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] outline-none placeholder:text-muted/80"
                  />
                  {canFiles && serverVoice && !draft.trim() ? (
                    <button
                      type="button"
                      onClick={() => void recorder.start()}
                      disabled={busy}
                      aria-label="Record a voice note"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink ring-1 ring-line transition hover:bg-canvas disabled:opacity-40"
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  ) : !serverVoice && dictation.supported ? (
                    <button
                      type="button"
                      onClick={dictation.toggle}
                      aria-label={dictation.listening ? "Stop listening" : "Speak your question"}
                      className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1 transition", dictation.listening ? "bg-rose-50 text-rose-600 ring-rose-200" : "bg-white text-ink ring-line hover:bg-canvas")}
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  ) : null}
                  {draft.trim() || !serverVoice || !canFiles ? (
                    <button
                      type="submit"
                      disabled={!draft.trim() || busy || uploading}
                      aria-label="Send"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-white transition hover:bg-brand-700 disabled:opacity-40"
                    >
                      <ArrowUp className="h-5 w-5" />
                    </button>
                  ) : null}
                </form>
              )}
              <div className="scrollbar-none -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-0.5">
                {cfg.chips.map((c) => (
                  <button
                    key={c.label}
                    onClick={() => send(c.prompt)}
                    disabled={busy}
                    className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-ink px-4 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
                  >
                    <c.icon className="h-4 w-4" /> {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      {canChange ? <ChangeLog open={logOpen} onClose={() => setLogOpen(false)} leadership={portal === "admin"} /> : null}
    </div>
  );
}
