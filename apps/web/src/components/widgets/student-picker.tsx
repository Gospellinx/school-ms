"use client";
import * as React from "react";
import { Label, Select } from "@/components/ui/input";
import { useApi } from "@/lib/api";
import { className, type SchoolClass, type Student } from "@/lib/types";

/** Pick a class, then a student in it. Calls onChange with the student id (or ""). */
export function StudentPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { data: classes } = useApi<SchoolClass[]>("classes");
  const [classId, setClassId] = React.useState("");
  React.useEffect(() => {
    if (!classId && classes?.length) setClassId(classes[0].id);
  }, [classes, classId]);
  const students = useApi<Student[]>(classId ? `students?classId=${classId}` : null);
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <Label>Class</Label>
        <Select value={classId} onChange={(e) => { setClassId(e.target.value); onChange(""); }} className="w-full">
          {(classes ?? []).map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
        </Select>
      </div>
      <div>
        <Label>Student</Label>
        <Select value={value} onChange={(e) => onChange(e.target.value)} className="w-full" required>
          <option value="">Choose…</option>
          {(students.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.lastName} {s.firstName} ({s.admissionNumber})</option>)}
        </Select>
      </div>
    </div>
  );
}
