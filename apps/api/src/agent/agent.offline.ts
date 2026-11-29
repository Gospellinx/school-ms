import type { AgentProposal } from './agent.actions';
import { AGENT_PAGES, pagesFor, Portal, Topic, topicsFor } from './agent.pages';

/** Live figures for one signed-in user, grouped by topic. Each line is one plain sentence. */
export interface AgentFacts {
  portal: Portal;
  name: string;
  firstName: string;
  schoolName: string | null;
  today: string;
  sections: Partial<Record<Topic, string[]>>;
  /** The few things most worth saying first, e.g. open alerts. */
  highlights: { text: string; href?: string }[];
}

export interface AgentAction {
  label: string;
  href: string;
}

export interface AgentReply {
  reply: string;
  actions: AgentAction[];
  followUps: string[];
  /** ai: written by Claude; offline: built from the facts without AI; safety: a fixed reply. */
  source: 'ai' | 'offline' | 'safety';
  /** Changes waiting for the user to confirm (staff only). Nothing is saved until they do. */
  proposals?: AgentProposal[];
}

const TOPIC_TITLE: Record<Topic, string> = {
  today: 'Today',
  fees: 'Fees',
  attendance: 'Attendance',
  results: 'Results',
  forecast: 'Exam readiness',
  scores: 'Score sheets',
  tests: 'Tests',
  teaching: 'Teaching',
  study: 'Studying',
  messages: 'Messages',
  schools: 'Schools',
  questions: 'Question bank',
  billing: 'Billing',
};

/** What to suggest next, per portal. Also shown as starter chips on the page. */
export const FOLLOW_UPS: Record<Portal, string[]> = {
  admin: ['Give me today’s summary', 'Who owes the most fees?', 'Which classes have not marked the register?', 'Who is at risk in WAEC?'],
  teacher: ['Which score sheets are left?', 'Who was absent today?', 'Plan a lesson for me', 'Which of my students need help?'],
  student: ['How ready am I for my exam?', 'Do I have any CBT tests?', 'How did I do last term?', 'Help me make a study plan'],
  parent: ['How much do I owe in fees?', 'How did my child do last term?', 'Is my child coming to school?', 'Is my child ready for the exam?'],
  'super-admin': ['Give me a platform summary', 'Which schools have not connected Paystack?', 'How big is the question bank?', 'Which school has the most students?'],
};

/** For topics with no figures: what the page does, so the reply is still useful. */
const STUDY_NOTE =
  'For step-by-step explanations, worked examples and quizzes on any topic, open the AI Tutor. It follows your school’s scheme of work.';

/** How to greet someone: "Mrs. Adeyemi" for "Mrs. Grace Adeyemi", otherwise the first name. */
export function greetingName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'there';
  const title = /^(mr|mrs|ms|miss|dr|prof|engr|chief|pastor|rev|alhaji|alhaja|barr|mallam|madam|sir)\.?$/i;
  if (parts.length > 1 && title.test(parts[0])) return `${parts[0]} ${parts[parts.length - 1]}`;
  return parts[0];
}

const unique = <T>(xs: T[], key: (x: T) => string) => xs.filter((x, i) => xs.findIndex((y) => key(y) === key(x)) === i);

/**
 * Answers without AI: finds what the question is about and replies with the matching live
 * figures and the pages to act on. Used when the school has no AI key, so the assistant is
 * still useful (and never makes anything up).
 */
export function offlineReply(facts: AgentFacts, message: string): AgentReply {
  const available = Object.keys(facts.sections).filter((k) => (facts.sections[k as Topic]?.length ?? 0) > 0) as Topic[];
  const pageTopics = unique(AGENT_PAGES[facts.portal].flatMap((p) => p.topics), (t) => t);
  let topics = topicsFor(message, unique([...available, ...pageTopics], (t) => t)).slice(0, 2);
  const followUps = FOLLOW_UPS[facts.portal].filter((f) => f.toLowerCase() !== message.trim().toLowerCase()).slice(0, 3);

  if (topics.length === 0) topics = available.includes('today') ? ['today'] : [];

  if (topics.length === 0) {
    const pages = AGENT_PAGES[facts.portal].filter((p) => p.topics.length).slice(0, 3);
    return {
      reply: `I’m not sure what you mean yet, ${facts.firstName}. Try one of the suggestions below, or open one of these pages.`,
      actions: pages.map((p) => ({ label: p.label, href: p.href })),
      followUps,
      source: 'offline',
    };
  }

  const parts: string[] = [];
  for (const t of topics) {
    const lines = facts.sections[t] ?? [];
    if (lines.length) {
      parts.push(topics.length > 1 || t !== 'today' ? `**${TOPIC_TITLE[t]}**\n\n${lines.map((l) => `- ${l}`).join('\n')}` : lines.map((l) => `- ${l}`).join('\n'));
    } else if (t === 'study') {
      parts.push(STUDY_NOTE);
    } else {
      const page = pagesFor(facts.portal, t)[0];
      parts.push(page ? `I don’t have figures on ${TOPIC_TITLE[t].toLowerCase()} to show here. ${page.label} has the details.` : `I don’t have anything on ${TOPIC_TITLE[t].toLowerCase()} yet.`);
    }
  }

  const intro = topics[0] === 'today' && topics.length === 1 ? `Here’s where things stand today, ${facts.firstName}:` : 'Here’s what I found:';
  const actions = unique(
    topics.flatMap((t) => pagesFor(facts.portal, t)),
    (p) => p.href,
  )
    .slice(0, 3)
    .map((p) => ({ label: p.label, href: p.href }));

  return { reply: `${intro}\n\n${parts.join('\n\n')}`, actions, followUps, source: 'offline' };
}
