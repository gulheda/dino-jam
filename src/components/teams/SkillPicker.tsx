"use client";

import { setSkillAction } from "@/app/actions/teams";
import { ActionForm, SelectField, SubmitButton } from "@/components/ui/Form";
import { SKILL_OPTIONS } from "@/lib/teams";

export function SkillPicker({ eventId, skill }: { eventId: string; skill: string | null }) {
  return (
    <ActionForm action={setSkillAction} hidden={{ eventId }} className="form form--row">
      <SelectField name="skill" label="Jam rolün" options={SKILL_OPTIONS} defaultValue={skill ?? undefined} help="Takımlar kurulurken bu role göre dengelenir." />
      <SubmitButton variant="secondary" pendingText="Kaydediliyor…">Kaydet</SubmitButton>
    </ActionForm>
  );
}
