import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { adminAutorizado } from "@/lib/admin/acesso";
import { diarioAtual } from "@/lib/diario/arquivo";
import { paraCliente } from "@/lib/diario/diario";
import { perfilVazio } from "@/lib/diario/perfil";
import { marcaDeLiberacao } from "@/lib/identidade/liberacao";
import { planoAceitaEmail } from "@/lib/rotina/lembrete";
import { smtpPronto } from "@/lib/rotina/smtp";
import { modeloEfetivo, modelosPublicos } from "@/lib/tutor/modelos";
import { Estudio } from "./estudo/estudio";
import type { Inicio } from "./estudo/contrato";
import { TelaBloqueio } from "./tela-bloqueio";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) redirect("/entrar");
  const diario = await diarioAtual();
  if (!diario.pessoaExistente(userId)) redirect("/entrar");
  const bloqueio = diario.bloqueioDe(userId);
  if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;

  // ?c= abre um chat direto; id que não é da pessoa cai no estúdio vazio, sem erro.
  const { c } = await searchParams;
  const chats = diario.listar(userId);
  const abertoId = typeof c === "string" && chats.some((item) => item.id === c) ? c : null;
  const aberto = abertoId ? diario.ler(userId, abertoId) : null;
  const plano = diario.planoDe(userId);
  const anuncio = diario.anuncioAtual();
  const recado = diario.recadoDe(userId);
  const manutencao = diario.manutencaoAtual();
  const perfil = diario.lerPerfil(userId) ?? perfilVazio();
  const desligados = diario.modelosDesligadosAtuais();

  const inicio: Inicio = {
    usuario: {
      id: userId,
      nome: sessao.user?.name ?? "Você",
      email: sessao.user?.email ?? "",
      admin: adminAutorizado(sessao.user?.email, userId),
    },
    chats,
    perfil,
    plano: {
      id: plano.id,
      nome: plano.nome,
      restantes: diario.restantes(userId),
      teto: diario.tetoDoDia(userId),
      voz: plano.voz,
      emailSemanal: planoAceitaEmail(plano.id),
    },
    smtpConfigurado: smtpPronto(),
    anuncio: anuncio ? { id: anuncio.id, texto: anuncio.texto, nivel: anuncio.nivel } : null,
    recado: recado ? { id: recado.id, texto: recado.texto, nivel: recado.nivel } : null,
    mensagensEspera: diario.mensagensEsperaAtuais(),
    atividadeVisual: diario.atividadeVisualAtual(),
    modelos: modelosPublicos(plano.id, desligados),
    modelo: modeloEfetivo(perfil.modelo, plano.id, desligados),
  };

  return (
    <Estudio
      inicio={inicio}
      chatInicial={aberto ? paraCliente(aberto) : null}
      manutencao={manutencao.ligada ? { texto: manutencao.texto, ate: manutencao.ate } : null}
      liberacao={marcaDeLiberacao()}
    />
  );
}
