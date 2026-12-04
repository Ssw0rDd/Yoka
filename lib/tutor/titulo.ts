import { consultaDaFala } from "@/lib/busca/consulta";
import { semMarcasDeCor } from "@/lib/leitura/markdown";

// Nome de chat vindo do modelo. A frase do aluno não serve: "me ensine química" não é um nome.
export function nomeDeChat(bruto: string, fala = ""): string {
  const nome = semMarcasDeCor(bruto).replace(/\s+/g, " ").trim().replace(/[.?!]+$/g, "").slice(0, 60);
  if (nome.length < 2 || nome.toLowerCase() === "chat novo") return "";
  const pedido = fala.replace(/\s+/g, " ").trim().toLowerCase();
  if (pedido && nome.toLowerCase() === pedido) return "";
  return nome;
}

// Nome de espera, sem chamar modelo: as palavras do assunto, com a primeira maiúscula.
export function nomeProvisorio(fala: string): string {
  const palavras = consultaDaFala(fala);
  if (!palavras) return "";
  return nomeDeChat(palavras.charAt(0).toUpperCase() + palavras.slice(1), fala);
}

// Se o turno falhou, diz se o nome provisório mostrado na lista volta ao título anterior.
// Cancelado mantém; bloqueio só mantém quando o servidor já gravou o nome.
export function tituloOtimistaCai(codigo: string, mensagem: string, nomeGuardado = false): boolean {
  if (codigo === "CANCELADO" || (codigo === "BLOQUEIO" && nomeGuardado)) return false;
  if (mensagem.startsWith("Não consegui guardar o nome do chat")) return true;
  return codigo === "LIMITE" || codigo === "BLOQUEIO" || codigo === "PEDIDO_INVALIDO" || codigo === "REDE";
}
