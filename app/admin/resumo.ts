import type { EntradaLinha } from "@/lib/admin/linha";
import { rotuloDaEntrada } from "@/lib/admin/linha";
import { dia, emReais, NOME_PLANO } from "./formato";

function nomePlano(bruto: string | undefined): string {
  if (!bruto) return "?";
  return (NOME_PLANO as Record<string, string>)[bruto] ?? bruto;
}

function centavos(bruto: string | undefined): string {
  const valor = Number(bruto);
  return Number.isFinite(valor) ? emReais(valor) : "valor desconhecido";
}

function maiuscula(texto: string): string {
  return texto ? texto[0]!.toLocaleUpperCase("pt-BR") + texto.slice(1) : texto;
}

function resumoDaAcao(entrada: EntradaLinha, admin: string): string {
  const por = admin ? ` · por ${admin}` : "";
  switch (entrada.acao) {
    case "plano": return `Equipe trocou o plano para ${nomePlano(entrada.detalhe)}${por}`;
    case "estender": return `Equipe estendeu a validade em ${entrada.detalhe || "?"} dias${por}`;
    case "bloquear": return `Equipe pausou a conta${por}`;
    case "desbloquear": return `Equipe soltou a conta${por}`;
    case "cota": return `Equipe zerou a cota de hoje${por}`;
    case "recado": return `Equipe mandou um recado individual${por}`;
    case "sessao": return `Equipe encerrou as sessões${por}`;
    case "extras": return `Equipe deu ${entrada.detalhe || "?"} perguntas extras para hoje${por}`;
    case "nota": return `Equipe ${entrada.detalhe === "apagada" ? "apagou" : "editou"} a nota interna${por}`;
    case "reset-senha": return `Equipe enviou o e-mail de redefinição de senha${por}`;
    default: return `${rotuloDaEntrada(entrada)}${entrada.detalhe ? `: ${entrada.detalhe}` : ""}${por}`;
  }
}

// Frase curta e legível para uma linha da linha do tempo. O detalhe bruto continua nos detalhes.
export function resumoDaEntrada(entrada: EntradaLinha, nomes: Record<string, string> = {}): string {
  const d = entrada.detalhe;
  if (entrada.tipo === "auditoria") return resumoDaAcao(entrada, entrada.adminId ? nomes[entrada.adminId] ?? "" : "");
  // Os padrões abaixo seguem o texto que o servidor grava no registro; mudou lá, muda aqui.
  switch (entrada.tipo) {
    case "turno": {
      const pergunta = /^pergunta (\d+) de (\d+)$/.exec(d);
      if (pergunta) return `Fez a pergunta ${pergunta[1]} de ${pergunta[2]} do dia`;
      if (d.startsWith("pergunta devolvida")) return "Pergunta devolvida: o turno falhou, foi cancelado ou recusado";
      if (d === "desafio gerado") return "Gerou um desafio";
      break;
    }
    case "cota": return `Bateu o limite: ${d}`;
    case "login": return maiuscula(d) || "Entrou";
    case "login-recusado": return `Login recusado: ${d}`;
    case "cadastro": return d === "conta Google" ? "Criou a conta com Google" : d === "primeira entrada" ? "Primeira entrada" : "Criou a conta com e-mail e senha";
    case "reset": return d === "pedido" ? "Pediu o link para trocar a senha" : maiuscula(d);
    case "checkout": {
      const criado = /^criado: (\w+) (\d+) centavos$/.exec(d);
      if (criado) return `Abriu checkout do ${nomePlano(criado[1])} (${centavos(criado[2])})`;
      const fim = /^(expirou|falhou): (\w+)$/.exec(d);
      if (fim) return `Checkout do ${nomePlano(fim[2])} ${fim[1]}`;
      break;
    }
    case "pagamento": {
      const pago = /^confirmado: (\w+) (\d+) centavos; plano até (\S+)$/.exec(d);
      if (pago) return `Pagamento confirmado: ${nomePlano(pago[1])}, ${centavos(pago[2])} · plano até ${dia(pago[3])}`;
      break;
    }
    case "voz": {
      const leitura = /^leitura: (\d+) caracteres$/.exec(d);
      if (leitura) return `Ouviu uma leitura em voz (${leitura[1]} caracteres)`;
      const fala = /^transcrição: (\d+) KB$/.exec(d);
      if (fala) return `Falou com o tutor (áudio de ${fala[1]} KB)`;
      if (d.endsWith("falhou")) return `Voz: ${d}`;
      break;
    }
    default: break;
  }
  return `${rotuloDaEntrada(entrada)}${d ? `: ${d}` : ""}`;
}
