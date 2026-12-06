type Tecla = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "target">;

export function atalhoDesfazerDesenho(evento: Tecla): boolean {
  if (evento.key.toLowerCase() !== "z" || !(evento.ctrlKey || evento.metaKey) || evento.shiftKey || evento.altKey) return false;
  const alvo = evento.target as { closest?: (seletor: string) => unknown } | null;
  if (alvo?.closest?.("input, textarea, select, [contenteditable], [role='textbox']")) return false;
  const modal = alvo?.closest?.("[aria-modal='true']");
  return !modal || Boolean(alvo?.closest?.("[data-atalho-desenho]"));
}
