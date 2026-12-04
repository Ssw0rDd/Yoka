import { z } from "zod";
import { corpoJson, falha, muitos, naoEncontrado } from "@/lib/api/http";
import { freioManutencaoPublica } from "@/lib/api/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { permitir } from "@/lib/limite";
import { codigoLimpo, entrarNaSala, estadoDaSala, hashDoCodigo, hashDoParticipante, novoTokenParticipante, participanteDaSala, responderSala } from "@/lib/desafio/sala";
import { ipDoPedido } from "@/lib/prova/pedido";
import { anotarCodigoErrado, varrendoCodigos } from "@/lib/desafio/varredura";

const entrada = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("entrar") }),
  z.object({
    acao: z.literal("responder"),
    indice: z.number().int().min(0).max(9),
    revisao: z.number().int().min(0),
    key: z.enum(["A", "B", "C", "D"]),
  }),
]);

// Cookie do participante: o token fica no navegador, o diário guarda só o hash.
const nomeCookie = "yoka_desafio";

function hashDoCookie(req: Request): string | null {
  const valor = req.headers.get("cookie")?.split(";").map((parte) => parte.trim()).find((parte) => parte.startsWith(`${nomeCookie}=`))?.slice(nomeCookie.length + 1);
  return valor && /^[A-Za-z0-9_-]{43}$/.test(valor) ? hashDoParticipante(valor) : null;
}

function cookieDaSala(req: Request, codigo: string, token: string): string {
  const seguro = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  // Preso ao caminho desta sala e válido por 7 dias.
  return `${nomeCookie}=${token}; HttpOnly; SameSite=Lax; Path=/api/desafios/salas/${codigo}; Max-Age=604800${seguro}`;
}

type Contexto = { params: Promise<{ codigo: string }> };

// Estado público da sala, sem sessão. Com cookie de participante, vem junto a própria resposta.
export async function GET(req: Request, contexto: Contexto) {
  const codigo = codigoLimpo((await contexto.params).codigo);
  if (!codigo) return naoEncontrado("Sala");
  const ip = ipDoPedido(req);
  if (varrendoCodigos(ip)) return muitos("Muitas tentativas. Espere um pouco.");
  if (!permitir(`desafio-sala-leitura-ip-${ip}-${codigo}`, 500) || !permitir(`desafio-sala-leitura-${codigo}`, 500)) {
    return muitos("Muitas tentativas. Espere um minuto.");
  }
  const hash = hashDoCodigo(codigo);
  const primeiro = (await diarioAtual()).acharSalaDesafio(hash);
  if (!primeiro) {
    anotarCodigoErrado(ip);
    return naoEncontrado("Sala");
  }
  return operacaoDoUsuario(primeiro.chat.userId, async () => {
    const achado = (await diarioAtual()).acharSalaDesafio(hash);
    if (!achado) return naoEncontrado("Sala");
    const tokenHash = hashDoCookie(req);
    // Limite por participante quando o cookie vale; senão, por IP.
    const identidade = participanteDaSala(achado.sala, tokenHash) ? tokenHash : ip;
    if (!permitir(`desafio-sala-leitura-pessoa-${codigo}-${identidade}`, 40)) {
      return muitos("Muitas consultas à sala. Espere um minuto.");
    }
    return Response.json(estadoDaSala(achado.sala, tokenHash), { headers: { "Cache-Control": "no-store" } });
  });
}

// Entrar na sala ou responder a pergunta atual. Quem entra recebe o cookie de participante.
export async function POST(req: Request, contexto: Contexto) {
  const manutencao = await freioManutencaoPublica();
  if (manutencao) return manutencao;
  const codigo = codigoLimpo((await contexto.params).codigo);
  if (!codigo) return naoEncontrado("Sala");
  const ip = ipDoPedido(req);
  if (varrendoCodigos(ip)) return muitos("Muitas tentativas. Espere um pouco.");
  if (!permitir(`desafio-sala-escrita-${ip}-${codigo}`, 30) || !permitir(`desafio-sala-escrita-${codigo}`, 200)) {
    return muitos("Muitas ações nesta sala. Espere um minuto.");
  }
  const corpo = entrada.safeParse(await corpoJson(req));
  if (!corpo.success) return falha(409, "CONFLITO", "Atualize a sala para continuar.");
  const hash = hashDoCodigo(codigo);
  const diario = await diarioAtual();
  const primeiro = diario.acharSalaDesafio(hash);
  if (!primeiro) {
    anotarCodigoErrado(ip);
    return naoEncontrado("Sala");
  }
  return operacaoDoUsuario(primeiro.chat.userId, async () => {
    const manutencaoAtual = await freioManutencaoPublica();
    if (manutencaoAtual) return manutencaoAtual;
    const atual = (await diarioAtual()).acharSalaDesafio(hash);
    if (!atual) return naoEncontrado("Sala");
    const { chat, sala } = atual;
    const anterior = structuredClone(sala);
    const tokenAntigo = hashDoCookie(req);
    let tokenNovo: string | null = null;
    if (corpo.data.acao === "entrar") {
      // Já está na sala: entrar de novo não ocupa outra vaga.
      if (tokenAntigo && participanteDaSala(sala, tokenAntigo)) {
        return Response.json(estadoDaSala(sala, tokenAntigo), { headers: { "Cache-Control": "no-store" } });
      }
      // Ritmo de entradas por IP: segura quem tenta lotar a sala sozinho, mas uma turma no mesmo Wi-Fi ainda entra.
      if (!permitir(`desafio-sala-entrada-${ip}-${codigo}`, 6)) return muitos("Muita gente entrando daqui. Espere um minuto.");
      tokenNovo = novoTokenParticipante();
      const resultado = entrarNaSala(sala, hashDoParticipante(tokenNovo));
      if (resultado === "cheia") return muitos("Esta sala está cheia.");
      if (resultado === "encerrada") return falha(409, "CONFLITO", "Esta sala já fechou.");
    } else {
      if (!tokenAntigo) return falha(409, "CONFLITO", "Entre na sala para responder.");
      const resultado = responderSala(sala, tokenAntigo, corpo.data.indice, corpo.data.revisao, corpo.data.key);
      if (resultado === "recusada") return falha(409, "CONFLITO", "Esta pergunta mudou. Atualize a sala.");
      // Resposta repetida não grava nada.
      if (resultado === "repetida") {
        return Response.json(estadoDaSala(sala, tokenAntigo), { headers: { "Cache-Control": "no-store" } });
      }
    }
    try {
      const salvo = await diario.confirmarEdicao(chat.userId, chat, (gravado) => {
        const indiceSala = (gravado.desafioSalas ?? []).findIndex((item) => item.hash === hash);
        if (indiceSala >= 0) gravado.desafioSalas![indiceSala] = anterior;
      });
      if (!salvo) return naoEncontrado("Sala");
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a sala. Tente de novo.");
    }
    const tokenHash = tokenNovo ? hashDoParticipante(tokenNovo) : hashDoCookie(req);
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (tokenNovo) headers.set("Set-Cookie", cookieDaSala(req, codigo, tokenNovo));
    return Response.json(estadoDaSala(sala, tokenHash), { headers });
  });
}
