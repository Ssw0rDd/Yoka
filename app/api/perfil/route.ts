import { z } from "zod";
import { diarioAtual } from "@/lib/diario/arquivo";
import { apagarFoto, gravarFoto, lerFoto } from "@/lib/diario/foto";
import { normalizarPerfil } from "@/lib/diario/perfil";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { corpoJson, falha, invalido, muitos, semSessao } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { DIAS } from "@/lib/rotina/dias";
import { planoAceitaEmail } from "@/lib/rotina/lembrete";
import { TONS } from "@/lib/tutor/tom";
import { ehIdModelo, recusaDoModelo } from "@/lib/tutor/modelos";
import { lerCategorias } from "@/lib/vestibular/categorias";

const perfilSchema = z.object({
  nome: z.string().max(80).optional(),
  tom: z.enum(TONS).optional(),
  tema: z.enum(["escuro", "claro"]).optional(),
  letra: z.enum(["p", "m", "g"]).optional(),
  exemplos: z.boolean().optional(),
  figuras: z.boolean().optional(),
  vozAuto: z.boolean().optional(),
  interromperAoFalar: z.boolean().optional(),
  jeito: z.string().max(200).optional(),
  temFoto: z.boolean().optional(),
  rotinaTexto: z.string().max(400).optional(),
  rotinaDias: z.array(z.enum(DIAS)).max(7).optional(),
  rotinaEmail: z.boolean().optional(),
  consenteResumoGeral: z.boolean().optional(),
  vestibularVisto: z.boolean().optional(),
  vestibulares: z.array(z.object({
    exame: z.string().max(40),
    nomeLivre: z.string().max(80).optional(),
    dataLivre: z.string().max(10).optional(),
    materias: z.array(z.string().max(20)).max(20).optional(),
  })).max(12).optional(),
  modelo: z.string().max(40).optional(),
});

export async function GET() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const diario = await diarioAtual();
  return Response.json({ perfil: diario.lerPerfil(userId) });
}

export async function PATCH(req: Request) {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`perfil-${userId}`, 30)) return muitos("Muitas alterações seguidas. Espere um pouco.");
  const bruto = perfilSchema.safeParse(await corpoJson(req));
  if (!bruto.success) return invalido("Não entendi a configuração.");
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const manutencaoAtual = await freioManutencao(userId);
    if (manutencaoAtual) return manutencaoAtual;
    const diario = await diarioAtual();
    const atual = diario.lerPerfil(userId);
    const plano = diario.planoDe(userId);
    if (bruto.data.modelo !== undefined) {
      const recusa = recusaDoModelo(bruto.data.modelo, plano.id, diario.modelosDesligadosAtuais());
      if (recusa) return recusa.status === 400 ? invalido(recusa.mensagem) : falha(403, "PROIBIDO", recusa.mensagem);
    }
    const proximo = normalizarPerfil({
      ...atual,
      ...bruto.data,
      interromperEscolhido: atual.interromperEscolhido === true || bruto.data.interromperAoFalar !== undefined,
      rotinaEmail: planoAceitaEmail(plano.id) && (bruto.data.rotinaEmail ?? atual.rotinaEmail),
      rotinaEmailEm: atual.rotinaEmailEm,
      rotinaEmailTentativaEm: atual.rotinaEmailTentativaEm,
      modelo: ehIdModelo(bruto.data.modelo) ? bruto.data.modelo : atual.modelo,
      vestibulares: bruto.data.vestibulares === undefined ? atual.vestibulares : lerCategorias(bruto.data.vestibulares),
    });
    const removerFoto = atual.temFoto && !proximo.temFoto;
    const fotoAnterior = removerFoto ? await lerFoto(userId) : null;
    try {
      if (removerFoto) await apagarFoto(userId);
      await diario.gravarPerfilConfirmado(userId, proximo);
    } catch {
      if (fotoAnterior) {
        try { await gravarFoto(userId, fotoAnterior.bytes); } catch { }
      }
      return falha(503, "INTERNO", "Não consegui guardar as preferências. Tente de novo.");
    }
    return Response.json({ perfil: proximo });
  });
}
