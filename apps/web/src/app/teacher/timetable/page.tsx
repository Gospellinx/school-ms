"use client";
import { TimetableView } from "@/components/pages/timetable";

export default function Page() {
  return <TimetableView title="My timetable" subtitle="Every class you teach this week." path="timetable/mine" detail={(s) => [s.className, s.arm].filter(Boolean).join(" ")} />;
}
