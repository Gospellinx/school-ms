import { Activity, BarChart3, BookCheck, BookOpen, Bot, Briefcase, Building2, CalendarCheck, CalendarDays, ClipboardList, CreditCard, Database, FileText, Globe, GraduationCap, Handshake, HeartHandshake, IdCard, LayoutDashboard, Library, LifeBuoy, MessageSquare, MonitorCheck, PlayCircle, Receipt, School, Settings, ShieldCheck, Sparkles, Target, UserCog, UserPlus, Users, Wallet, Zap, type LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import { AiMark } from "@/components/agent/robot";

export type Role = "super-admin" | "admin" | "teacher" | "student" | "parent";

export interface NavItem { label: string; href: string; icon: LucideIcon | ComponentType<{ className?: string; strokeWidth?: number }> }

export interface RoleConfig {
  role: Role;
  title: string;
  menu: NavItem[];
}

const settings = (base: string): NavItem[] => [
  { label: "Account Settings", href: `${base}/settings`, icon: Settings },
  { label: "Help & FAQs", href: `${base}/help`, icon: LifeBuoy },
];

export const roles: Record<Role, RoleConfig> = {
  "super-admin": {
    role: "super-admin",
    title: "Super Admin",
    menu: [
      { label: "Dashboard", href: "/super-admin", icon: LayoutDashboard },
      { label: "LearnPeak AI", href: "/super-admin/agent", icon: AiMark },
      { label: "Schools", href: "/super-admin/schools", icon: School },
      { label: "Billing", href: "/super-admin/billing", icon: CreditCard },
      { label: "Question Bank", href: "/super-admin/question-bank", icon: Library },
      { label: "Partners", href: "/super-admin/partners", icon: Handshake },
      { label: "Platform Users", href: "/super-admin/users", icon: UserCog },
    ],
  },
  admin: {
    role: "admin",
    title: "School Admin",
    menu: [
      { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
      { label: "LearnPeak AI", href: "/admin/agent", icon: AiMark },
      { label: "Live Monitor", href: "/admin/live", icon: Activity },
      { label: "Exam Forecast", href: "/admin/forecast", icon: Target },
      { label: "Admissions", href: "/admin/admissions", icon: UserPlus },
      { label: "Website", href: "/admin/website", icon: Globe },
      { label: "Students", href: "/admin/students", icon: GraduationCap },
      { label: "Staff", href: "/admin/staff", icon: Users },
      { label: "Classes & Subjects", href: "/admin/classes", icon: BookOpen },
      { label: "Timetable", href: "/admin/timetable", icon: CalendarDays },
      { label: "Results", href: "/admin/results", icon: BarChart3 },
      { label: "Attendance", href: "/admin/attendance", icon: CalendarCheck },
      { label: "Lessons", href: "/admin/lessons", icon: PlayCircle },
      { label: "Question Bank", href: "/admin/question-bank", icon: Database },
      { label: "Fees", href: "/admin/fees", icon: Wallet },
      { label: "Autopilot", href: "/admin/autopilot", icon: Zap },
      { label: "Finance & Payroll", href: "/admin/finance", icon: Receipt },
      { label: "Scratch & ID Cards", href: "/admin/cards", icon: IdCard },
      { label: "Facilities", href: "/admin/facilities", icon: Building2 },
      { label: "Recruitment", href: "/admin/recruitment", icon: Briefcase },
      { label: "Messages", href: "/admin/messages", icon: MessageSquare },
      { label: "Knowledge Base", href: "/admin/knowledge", icon: Library },
      { label: "Lesson Notes", href: "/admin/lesson-notes", icon: BookCheck },
      { label: "AI Usage & Safety", href: "/admin/ai", icon: ShieldCheck },
      { label: "Privacy (NDPA)", href: "/admin/privacy", icon: HeartHandshake },
      { label: "Plan & Billing", href: "/admin/billing", icon: CreditCard },
    ],
  },
  teacher: {
    role: "teacher",
    title: "Teacher",
    menu: [
      { label: "Dashboard", href: "/teacher", icon: LayoutDashboard },
      { label: "LearnPeak AI", href: "/teacher/agent", icon: AiMark },
      { label: "Live Monitor", href: "/teacher/live", icon: Activity },
      { label: "Exam Forecast", href: "/teacher/forecast", icon: Target },
      { label: "My Classes", href: "/teacher/classes", icon: BookOpen },
      { label: "Score Entry", href: "/teacher/scores", icon: ClipboardList },
      { label: "Attendance", href: "/teacher/attendance", icon: CalendarCheck },
      { label: "CBT Tests", href: "/teacher/cbt", icon: MonitorCheck },
      { label: "Lessons", href: "/teacher/lessons", icon: PlayCircle },
      { label: "Question Bank", href: "/teacher/question-bank", icon: Database },
      { label: "Teaching Assistant", href: "/teacher/assistant", icon: Sparkles },
      { label: "Lesson Notes", href: "/teacher/lesson-notes", icon: BookCheck },
      { label: "Knowledge Base", href: "/teacher/knowledge", icon: Library },
      { label: "Timetable", href: "/teacher/timetable", icon: CalendarDays },
      { label: "Payslips", href: "/teacher/payslips", icon: Receipt },
    ],
  },
  student: {
    role: "student",
    title: "Student",
    menu: [
      { label: "Dashboard", href: "/student", icon: LayoutDashboard },
      { label: "LearnPeak AI", href: "/student/agent", icon: AiMark },
      { label: "My Subjects", href: "/student/subjects", icon: BookOpen },
      { label: "Lessons", href: "/student/lessons", icon: PlayCircle },
      { label: "AI Tutor", href: "/student/tutor", icon: Bot },
      { label: "Exam Prep", href: "/student/prep", icon: Target },
      { label: "CBT Tests", href: "/student/cbt", icon: MonitorCheck },
      { label: "My Results", href: "/student/results", icon: FileText },
      { label: "Timetable", href: "/student/timetable", icon: CalendarDays },
      { label: "Library", href: "/student/library", icon: Library },
    ],
  },
  parent: {
    role: "parent",
    title: "Parent",
    menu: [
      { label: "Dashboard", href: "/parent", icon: LayoutDashboard },
      { label: "LearnPeak AI", href: "/parent/agent", icon: AiMark },
      { label: "Results", href: "/parent/results", icon: FileText },
      { label: "Exam Forecast", href: "/parent/forecast", icon: Target },
      { label: "Fees & Payments", href: "/parent/fees", icon: Wallet },
      { label: "Attendance", href: "/parent/attendance", icon: CalendarCheck },
      { label: "School Life", href: "/parent/school-life", icon: CalendarDays },
      { label: "Messages", href: "/parent/messages", icon: MessageSquare },
      { label: "Privacy", href: "/parent/privacy", icon: ShieldCheck },
    ],
  },
};

export function settingsFor(role: Role) {
  return settings(`/${role}`);
}
