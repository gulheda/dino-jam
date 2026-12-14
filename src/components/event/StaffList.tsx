/** Etkinlik ekibi (ödev 02, 18): yalnızca profilini herkese açık yapan organizatör, eğitmen ve jüri. İletişim bilgisi yok. */
export function StaffList({ staff }: { staff: { fullName: string; title: string | null; bio: string | null; roles: string[] }[] }) {
  return (
    <ul className="staff">
      {staff.map((p) => (
        <li key={p.fullName + p.roles.join()} className="staff__item hud-card chamfer">
          <p className="staff__roles">{p.roles.join(" · ")}</p>
          <p className="staff__name">{p.fullName}</p>
          {p.title && <p className="staff__title">{p.title}</p>}
          {p.bio && <p className="staff__bio">{p.bio}</p>}
        </li>
      ))}
    </ul>
  );
}
