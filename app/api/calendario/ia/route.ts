import { z } from "zod";
import { detalheDeUso } from "@/lib/admin/log";
import { corpoJson, invalido } from "@/lib/api/http";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { conferirProposta, MAX_DIAS_PROPOSTA, pedidoDoCalendario, propostaSchema } from "@/lib/preparo/calendario-ia";
import { periodo } from "@/lib/preparo/calendario-rota";
import { comPergunta } from "@/lib/preparo/cota";
import { pedirJson } from "@/lib/preparo/modelo";
import { PROMPT_CALENDARIO } from "@/lib/preparo/prompts";
import { outrasProvasDe, provasDaPessoa } from "@/lib/preparo/resumo";
import { entrarNoPreparo } from "@/lib/preparo/rota";
import { desempenhoDe } from "@/lib/simulado/entrega";

const corpoSchema = z.object({ pedido: z.string().max(500), de: z.string(), ate: z.string() });

export async function POST(req: Request) {
  const entrada = await entrarNoPreparo("calendario-ia", 6, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  const faixa = corpo.success ? periodo(corpo.data.de, corpo.data.ate, MAX_DIAS_PROPOSTA) : null;
  if (!corpo.success || !faixa) return invalido("Escolha um período de até dois meses.");
  const userId = entrada.userId;
  return comPergunta(userId, {
    ocupado: "Já estou montando um plano. Espere terminar.",
    mensagemFalha: "Não consegui montar o plano agora. Tente de novo.",
    montar: (diario) => {
      const hoje = diaEmSaoPaulo();
      const preparo = diario.preparoAtual();
      const provas = provasDaPessoa(diario, userId);
      const marcados = (preparo.calendarios[userId] ?? []).filter((item) => item.dia >= faixa.de && item.dia <= faixa.ate);
      const ocupados: Record<string, number> = {};
      for (const item of marcados) ocupados[item.dia] = (ocupados[item.dia] ?? 0) + 1;
      const limitePorMateria: Record<string, string> = {};
      for (const prova of provas) {
        if (!prova.data) continue;
        for (const materia of prova.materias) {
          if (!limitePorMateria[materia] || prova.data > limitePorMateria[materia]!) limitePorMateria[materia] = prova.data;
        }
      }
      const usuario = pedidoDoCalendario({
        pedido: corpo.data.pedido.trim() || "Monte um plano equilibrado para as minhas provas.",
        de: faixa.de,
        ate: faixa.ate,
        hoje,
        provas: provas.map((prova) => ({ nome: prova.sigla, materias: prova.materias, data: prova.data, dias: prova.dias })),
        fracas: desempenhoDe(preparo.entregas[userId] ?? [], undefined, outrasProvasDe(preparo, userId)).materias.slice(0, 4).map((item) => ({ materia: item.materia, pct: item.pct })),
        rotina: diario.lerPerfil(userId).rotinaDias,
        marcados,
      });
      return { hoje, ocupados, limitePorMateria, usuario };
    },
    pedir: async ({ hoje, ocupados, limitePorMateria, usuario }, diario) => {
      const bruto = await pedirJson("calendario", PROMPT_CALENDARIO, usuario, propostaSchema, {
        signal: req.signal,
        prioridade: diario.planoDe(userId).prioridade,
        registrar: (uso) => diario.registrarLog("modelo", detalheDeUso(uso), userId),
      });
      const itens = conferirProposta(bruto, { de: faixa.de, ate: faixa.ate, hoje, ocupados, limitePorMateria });
      return { resumo: bruto.resumo.replace(/\s+/g, " ").trim().slice(0, 400), itens };
    },
    responder: (proposta) => Response.json(proposta),
  });
}
