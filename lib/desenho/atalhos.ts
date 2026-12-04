type Tecla = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "target">;

// Ctrl/Cmd+Z desfaz o último traço, menos quando o foco está num campo de texto.
// Dentro de um modal só vale se for o modal do desenho (data-atalho-desenho).
export function atalhoDesfazerDesenho(evento: Tecla): boolean {
  if (evento.key.toLowerCase() !== "z" || !(evento.ctrlKey || evento.metaKey) || evento.shiftKey || evento.altKey) return false;
  const alvo = evento.target as { closest?: (seletor: string) => unknown } | null;
  if (alvo?.closest?.("input, textarea, select, [contenteditable], [role='textbox']")) return false;
  const modal = alvo?.closest?.("[aria-modal='true']");
  return !modal || Boolean(alvo?.closest?.("[data-atalho-desenho]"));
}
