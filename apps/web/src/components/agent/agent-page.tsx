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
  Mic,
  MonitorCheck,
  NotebookPen,
  PenLine,
  School,
  Sparkles,
  SquarePen,
  Sunrise,
  Target,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Markdown } from "@/components/ui/markdown";
import { ErrorNote } from "@/components/ui/feedback";
import { api, useApi } from "@/lib/api";
import type { AgentHome, AgentPortal, AgentReply } from "@/lib/types";
import { cn } from "@/lib/utils";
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
  sun: "from-amber-400 to-orange-500 shadow-orange-500/25",
  brand: "from-brand-500 to-orchid-400 shadow-brand-500/25",
  sky: "from-sky-400 to-emerald-400 shadow-sky-500/25",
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
    who: "Linx School team",
    cards: [
      { title: "An overview of every school on Linx, with headline numbers", tag: "Schools", prompt: "Give me a platform summary", icon: School, tone: TONES.sun },
      { title: "See which schools have not connected Paystack yet", tag: "Payments", prompt: "Which schools have not connected Paystack?", icon: CreditCard, tone: TONES.brand },
      { title: "Check question bank coverage for WAEC, NECO, JAMB and BECE", tag: "Question bank", prompt: "How big is the question bank?", icon: Library, tone: TONES.sky },
    ],
    chips: [
      { label: "Biggest schools", prompt: "Which school has the most students?", icon: Users },
      { label: "Fees collected", prompt: "How much in fees has gone through Linx?", icon: Wallet },
      { label: "Billing", prompt: "What is the billing status?", icon: CreditCard },
      { label: "Summary", prompt: "Give me a platform summary", icon: Sparkles },
    ],
  },
};

// ------------------------------------------------------------ Conversation state

interface Turn {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions?: AgentReply["actions"];
  followUps?: string[];
  source?: AgentReply["source"];
  failed?: boolean;
}

const storageKey = (portal: AgentPortal, name: string) => `linx-ai:${portal}:${name}`;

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

// ------------------------------------------------------------ Voice input

type Recognition = { lang: string; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function useVoice(onText: (t: string) => void) {
  const [supported, setSupported] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const rec = React.useRef<Recognition | null>(null);
  React.useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    setSupported(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);
  const toggle = () => {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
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

// ------------------------------------------------------------ Page

export function AgentPage({ portal }: { portal: AgentPortal }) {
  const { data: home, error } = useApi<AgentHome>("agent");
  const cfg = ROLE[portal];
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [draft, setDraft] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const key = home ? storageKey(portal, home.name) : null;
  const endRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const voice = useVoice((t) => setDraft((d) => (d ? `${d} ${t}` : t)));

  React.useEffect(() => {
    if (key) setTurns(loadTurns(key));
  }, [key]);
  React.useEffect(() => {
    if (key) saveTurns(key, turns.filter((t) => !t.failed));
  }, [key, turns]);
  React.useEffect(() => {
    if (turns.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, busy]);

  // Grow the box with what is typed, up to about five lines.
  React.useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const history = turns.filter((t) => !t.failed).map((t) => ({ role: t.role, text: t.text }));
    const mine: Turn = { id: `u${Date.now()}`, role: "user", text: message };
    setTurns((ts) => [...ts, mine]);
    setDraft("");
    setBusy(true);
    try {
      const r = await api<AgentReply>("agent/chat", { method: "POST", body: { message, history } });
      setTurns((ts) => [...ts, { id: `a${Date.now()}`, role: "assistant", text: r.reply, actions: r.actions, followUps: r.followUps, source: r.source }]);
    } catch (e) {
      setTurns((ts) => [...ts, { id: `e${Date.now()}`, role: "assistant", text: (e as Error).message, failed: true }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  const chatting = turns.length > 0;
  const bubble = home?.highlights[0]?.text ?? "Hey there! Need a hand today?";

  return (
    <div className="relative -mx-1 overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_80px_-40px_rgba(74,37,173,0.35)] ring-1 ring-white sm:mx-0 lg:rounded-[2.25rem]">
      {/* Soft lavender, sky and peach light, like morning through a window */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 85% 0%, rgba(255,226,196,0.55), transparent 70%), radial-gradient(50% 60% at 100% 70%, rgba(186,206,255,0.55), transparent 70%), radial-gradient(60% 60% at 0% 100%, rgba(217,206,255,0.6), transparent 70%), linear-gradient(180deg, #f7f6ff 0%, #f1f0fb 100%)",
        }}
      />

      <div className={cn("relative flex flex-col px-4 py-4 sm:px-8 sm:py-6 lg:px-10", chatting ? "min-h-[calc(100dvh-7rem)]" : "min-h-[calc(100dvh-7rem)] lg:min-h-[calc(100dvh-6.5rem)]")}>
        {/* Top bar */}
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-line">
              <Sparkles className="h-4 w-4 text-brand-600" />
            </span>
            <span className="truncate">
              Linx AI <span className="hidden text-muted sm:inline">· {cfg.who}</span>
            </span>
          </div>
          <p className="hidden flex-1 text-center text-sm font-semibold md:block">{home ? longDate(home.today) : ""}</p>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {chatting ? (
              <button
                onClick={() => setTurns([])}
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
                className="flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold whitespace-nowrap text-white"
              >
                <Sparkles className="h-4 w-4" />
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
                  className="group flex flex-col items-start gap-3 rounded-3xl bg-white/95 p-5 text-left shadow-[0_10px_30px_-18px_rgba(22,21,28,0.35)] ring-1 ring-white transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgba(74,37,173,0.45)] focus-visible:outline-2 focus-visible:outline-brand-500 sm:min-h-[14.5rem] sm:p-6"
                >
                  <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg", c.tone)}>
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
                <div key={t.id} className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg bg-ink px-4 py-3 text-[15px] leading-relaxed text-white">
                  {t.text}
                </div>
              ) : (
                <div key={t.id} className="flex max-w-[95%] items-start gap-3">
                  <RobotAvatar />
                  <div className="min-w-0 flex-1">
                    <div className={cn("rounded-3xl rounded-tl-lg px-4 py-3.5 shadow-sm", t.failed ? "bg-rose-50 text-rose-700" : "bg-white")}>
                      <Markdown text={t.text} className="flex flex-col gap-2 text-[15px] leading-relaxed" />
                      {t.actions?.length ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {t.actions.map((a) => (
                            <Link key={a.href} href={a.href} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-50 px-3.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
                              {a.label} <ArrowUpRight className="h-4 w-4" />
                            </Link>
                          ))}
                        </div>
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
                <span className="flex h-11 items-center gap-1.5 rounded-3xl rounded-tl-lg bg-white px-4 shadow-sm" aria-label="Linx AI is thinking">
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
          <div className="rounded-[1.75rem] bg-white/55 p-1.5 shadow-[0_20px_50px_-30px_rgba(22,21,28,0.45)] ring-1 ring-white backdrop-blur">
            <div className="flex items-center justify-between gap-3 px-3 pt-1.5 pb-2 text-[13px] text-muted">
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                {home?.mode === "practice" ? "Answers from your school’s live records" : "Knows your school’s live records"}
              </span>
              <span className="hidden shrink-0 items-center gap-1.5 sm:flex">
                <Sparkles className="h-3.5 w-3.5" /> Powered by Linx AI
              </span>
            </div>
            <div className="rounded-3xl bg-white p-3 shadow-sm sm:p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(draft);
                }}
                className="flex items-end gap-2"
              >
                <label htmlFor="linx-ask" className="sr-only">
                  Ask Linx AI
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
                  placeholder="Ask Linx AI anything…"
                  className="min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] outline-none placeholder:text-muted/80"
                />
                {voice.supported ? (
                  <button
                    type="button"
                    onClick={voice.toggle}
                    aria-label={voice.listening ? "Stop listening" : "Speak your question"}
                    className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1 transition", voice.listening ? "bg-rose-50 text-rose-600 ring-rose-200" : "bg-white text-ink ring-line hover:bg-canvas")}
                  >
                    <Mic className="h-5 w-5" />
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={!draft.trim() || busy}
                  aria-label="Send"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-white transition hover:bg-brand-700 disabled:opacity-40"
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
              </form>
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
    </div>
  );
}
