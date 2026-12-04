// Para onde o foco vai quando um diálogo, painel ou tela de pausa some. Funções puras, testadas sem DOM.
export function focoAindaNaTela(elemento: { isConnected: boolean } | null): boolean {
  return Boolean(elemento?.isConnected);
}

export function destinoDoFoco(
  anteriorNaTela: boolean,
  dialogoNaTela: boolean,
  campoNaTela = false,
  provaNaTela = false,
  painelCobre = false,
  listaCobre = false,
): "anterior" | "dialogo" | "campo" | "prova" | "painel" | "lista" | "nenhum" {
  // Ordem: quem tinha o foco, o diálogo, o que cobre o campo no celular, o campo, a prova.
  if (anteriorNaTela) return "anterior";
  if (dialogoNaTela) return "dialogo";
  if (listaCobre) return "lista";
  if (painelCobre) return "painel";
  if (campoNaTela) return "campo";
  if (provaNaTela) return "prova";
  return "nenhum";
}

export function painelCobreOCampo(painelNaTela: boolean, telaEstreita: boolean): boolean {
  return painelNaTela && telaEstreita;
}

export function listaCobreOCampo(listaAberta: boolean, telaDeCelular: boolean): boolean {
  return listaAberta && telaDeCelular;
}

export function podeReceberFoco(naTela: boolean, inerte: boolean): boolean {
  return naTela && !inerte;
}

// Prende o Tab dentro do diálogo aberto, dando a volta no primeiro e no último focável.
export function conterTabNoDialogo(evento: KeyboardEvent, dialogo: HTMLElement): void {
  if (evento.key !== "Tab") return;
  const focaveis = [...dialogo.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]')]
    .filter((elemento) => elemento.tabIndex >= 0 && !elemento.matches(":disabled") && !elemento.closest('[inert], [hidden], [aria-hidden="true"]'));
  const primeiro = focaveis[0];
  const ultimo = focaveis.at(-1);
  if (!primeiro || !ultimo) { evento.preventDefault(); dialogo.focus(); return; }
  if (!dialogo.contains(document.activeElement)) {
    evento.preventDefault();
    (evento.shiftKey ? ultimo : primeiro).focus();
  } else if (evento.shiftKey && document.activeElement === primeiro) {
    evento.preventDefault();
    ultimo.focus();
  } else if (!evento.shiftKey && document.activeElement === ultimo) {
    evento.preventDefault();
    primeiro.focus();
  }
}

export function focarCampoAoVoltarDaPausa(voltou: boolean): boolean {
  return voltou;
}

export function fecharVozNaPausa(emPausa: boolean, vozAberta: boolean): boolean {
  return emPausa && vozAberta;
}

export function fecharPreferenciasNaPausa(emPausa: boolean, abertas: boolean): boolean {
  return emPausa && abertas;
}

export const ALVO_FOCO_PAUSA = "pausa-tela";

// Pausa nova (outro motivo ou prazo) puxa o foco de novo; a mesma não rouba o foco a cada render.
export function chaveDaPausa(motivo: string | null, ate: string | null): string {
  return `${ate ?? ""}\n${motivo ?? ""}`;
}

export function focarPausaDeNovo(chave: string, jaFocada: string | null): boolean {
  return jaFocada !== chave;
}
