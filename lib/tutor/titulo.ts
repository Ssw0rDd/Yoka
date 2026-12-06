import { consultaDaFala } from "@/lib/busca/consulta";
import { semMarcasDeCor } from "@/lib/leitura/markdown";

export function nomeDeChat(bruto: string, fala = ""): string {
  const nome = semMarcasDeCor(bruto).replace(/\s+/g, " ").trim().replace(/[.?!]+$/g, "").slice(0, 60);
  if (nome.length < 2 || nome.toLowerCase() === "chat novo") return "";
  const pedido = fala.replace(/\s+/g, " ").trim().toLowerCase();
  if (pedido && nome.toLowerCase() === pedido) return "";
  return nome;
}

export function nomeProvisorio(fala: string): string {
  const palavras = consultaDaFala(fala);
  if (!palavras) return "";
  return nomeDeChat(palavras.charAt(0).toUpperCase() + palavras.slice(1), fala);
}

export function tituloOtimistaCai(codigo: string, mensagem: string, nomeGuardado = false): boolean {
  if (codigo === "CANCELADO" || (codigo === "BLOQUEIO" && nomeGuardado)) return false;
  if (mensagem.startsWith("Não consegui guardar o nome do chat")) return true;
  return codigo === "LIMITE" || codigo === "BLOQUEIO" || codigo === "PEDIDO_INVALIDO" || codigo === "REDE";
}
