import { colorName, type CreativeKind } from "@/lib/creative";

/** Sandıktaki girdiler: kavram rozeti, renk karesi, cümle alıntısı. Yazan gösterilmez. */
export function ChestItems({ items }: { items: { kind: CreativeKind; value: string }[] }) {
  return (
    <ul className="chest-items">
      {items.map((i, n) => (
        <li key={`${i.kind}-${n}`} className={`chest-item chest-item--${i.kind}`}>
          {i.kind === "color" ? (
            <><span className="chest-item__swatch" style={{ background: i.value }} aria-hidden="true" /><span>{colorName(i.value)} <small>{i.value}</small></span></>
          ) : i.kind === "sentence" ? <q>{i.value}</q> : <strong>{i.value}</strong>}
        </li>
      ))}
    </ul>
  );
}
