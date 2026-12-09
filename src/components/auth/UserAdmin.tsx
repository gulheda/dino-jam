"use client";

import { assignRoleAction, setUserActiveAction } from "@/app/actions/users";
import { ActionForm, SubmitButton } from "@/components/ui/Form";
import { ROLE_LABEL } from "@/lib/format";

export function ActiveToggle({ userId, isActive, self }: { userId: string; isActive: boolean; self: boolean }) {
  if (self) return <span className="field__help">Sen</span>;
  return (
    <ActionForm action={setUserActiveAction} className="inline-form" hidden={{ userId, active: isActive ? "0" : "1" }}>
      <SubmitButton variant={isActive ? "danger" : "secondary"} pendingText="…">{isActive ? "Pasifleştir" : "Aktifleştir"}</SubmitButton>
    </ActionForm>
  );
}

export function AssignRoleForm({ users, events }: { users: { id: string; fullName: string }[]; events: { id: string; name: string }[] }) {
  return (
    <ActionForm action={assignRoleAction} className="form form--row">
      <label className="field"><span className="field__label">Kullanıcı</span>
        <select name="userId" className="field__input" required>{users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select>
      </label>
      <label className="field"><span className="field__label">Etkinlik</span>
        <select name="eventId" className="field__input">
          <option value="">Global (yalnızca admin)</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      </label>
      <label className="field"><span className="field__label">Rol</span>
        <select name="role" className="field__input">{Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </label>
      <SubmitButton pendingText="Atanıyor…">Rol ata</SubmitButton>
    </ActionForm>
  );
}
