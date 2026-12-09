import { SKILL_LABEL, type SkillKey } from "@/lib/teams";

export function SkillBadge({ skill }: { skill: SkillKey | null }) {
  if (!skill) return <span className="badge badge--muted">ROL YOK</span>;
  const [label, cls] = SKILL_LABEL[skill];
  return <span className={`badge ${cls}`}>{label}</span>;
}
