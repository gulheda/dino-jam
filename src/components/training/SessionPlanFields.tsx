import { DateTimeField } from "@/components/admin/ListEditor";
import { Field, TextAreaField } from "@/components/ui/Form";
import { InstructorChecks } from "./InstructorChecks";

/** Plan ve düzenleme formunun ortak alanları. */
export function SessionPlanFields({ instructors, initial }: {
  instructors: { userId: string; fullName: string; role: string }[];
  initial?: { title: string; description: string; startsAt: Date; endsAt: Date; location: string | null; instructorIds: string[] };
}) {
  return (
    <>
      <Field name="title" label="Başlık" maxLength={120} defaultValue={initial?.title} autoComplete="off" />
      <TextAreaField name="description" label="Açıklama" required={false} maxLength={2000} defaultValue={initial?.description} />
      <div className="form form--row">
        <DateTimeField name="startsAt" label="Başlangıç" required initial={initial?.startsAt.toISOString() ?? null} />
        <DateTimeField name="endsAt" label="Bitiş" required initial={initial?.endsAt.toISOString() ?? null} />
      </div>
      <Field name="location" label="Yer" required={false} maxLength={120} defaultValue={initial?.location ?? ""} />
      <InstructorChecks instructors={instructors} initial={initial?.instructorIds} />
    </>
  );
}
