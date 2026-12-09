// tokens.json (W3C DTCG) → src/styles/tokens.css. Elle düzenleme: tokens.json'u değiştir.
import { readFileSync, writeFileSync } from "node:fs";

const tokens = JSON.parse(readFileSync(new URL("../tokens.json", import.meta.url), "utf8"));

function flatten(node, path = [], out = {}) {
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith("$")) continue;
    if (value && typeof value === "object" && "$value" in value) out[[...path, key].join("-")] = value.$value;
    else if (value && typeof value === "object") flatten(value, [...path, key], out);
  }
  return out;
}

const { theme = {}, ...base } = tokens;
const decl = (vars) => Object.entries(vars).map(([k, v]) => `  --${k}: ${v};`).join("\n");

let css = "/* Üretilmiş dosya: npm run tokens. Kaynak: tokens.json */\n";
css += `:root, [data-theme="night"] {\n${decl(flatten(base))}\n}\n`;
for (const [name, overrides] of Object.entries(theme)) {
  css += `[data-theme="${name}"] {\n${decl(flatten(overrides))}\n}\n`;
}
writeFileSync(new URL("../src/styles/tokens.css", import.meta.url), css);
console.log("tokens.css yazıldı");
