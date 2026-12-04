// Transmite o turno como NDJSON: start, prévias do texto, etapas, heartbeat e, no fim, final ou error.
import type { ChatPublico } from "@/lib/diario/diario";
// Só tipo: este módulo roda também sob `node --test` sem resolver caminhos sem extensão.
import type { Etapa } from "./types";

export type EventoTurno =
  | { type: "start" | "heartbeat" | "reset" }
  | { type: "preview"; text: string }
  | { type: "etapa"; etapa: Etapa }
  | { type: "final"; chat: ChatPublico }
  | { type: "error"; status: number; error: { code: string; message: string; motivo?: string | null; ate?: string | null; nomeGuardado?: boolean } };

type Executar = (
  signal: AbortSignal,
  publicar: (texto: string) => void,
  anunciar: (etapa: Etapa) => void,
) => Promise<Response>;

export function transmitirTurno(executar: Executar, externo: AbortSignal): Response {
  const controle = new AbortController();
  const signal = AbortSignal.any([externo, controle.signal]);
  const codificar = new TextEncoder();
  let aberto = true;
  let ultimoTexto = "";
  let ultimaPublicacao = 0;
  let ultimaEtapa = "";
  let batimento: ReturnType<typeof setInterval> | null = null;

  const corpo = new ReadableStream<Uint8Array>({
    start(controlador) {
      const enviar = (evento: EventoTurno) => {
        if (aberto) controlador.enqueue(codificar.encode(`${JSON.stringify(evento)}\n`));
      };
      const publicar = (texto: string) => {
        if (!aberto || signal.aborted) return;
        if (!texto) {
          if (ultimoTexto) enviar({ type: "reset" });
          ultimoTexto = "";
          return;
        }
        if (texto === ultimoTexto) return;
        const agora = Date.now();
        // Segura a prévia: só manda de novo com 32 caracteres a mais ou depois de 180 ms.
        if (ultimoTexto && texto.length - ultimoTexto.length < 32 && agora - ultimaPublicacao < 180) return;
        ultimoTexto = texto;
        ultimaPublicacao = agora;
        enviar({ type: "preview", text: texto });
      };
      // A etapa chega já limpa de takeTurn (etapaValida). Aqui só copia os dois campos
      // e corta a repetição: a mesma etapa seguida (outra tentativa de modelo) não vira passo novo.
      const anunciar = (bruta: Etapa) => {
        if (!aberto || signal.aborted || typeof bruta?.id !== "string") return;
        const etapa: Etapa = typeof bruta.detalhe === "string" && bruta.detalhe
          ? { id: bruta.id, detalhe: bruta.detalhe.slice(0, 80) }
          : { id: bruta.id };
        const marca = `${etapa.id}|${etapa.detalhe ?? ""}`;
        if (marca === ultimaEtapa) return;
        ultimaEtapa = marca;
        enviar({ type: "etapa", etapa });
      };

      enviar({ type: "start" });
      // Batimento para proxy e navegador não derrubarem a conexão enquanto o modelo pensa.
      batimento = setInterval(() => {
        if (!signal.aborted) enviar({ type: "heartbeat" });
      }, 12_000);
      void (async () => {
        try {
          const resposta = await executar(signal, publicar, anunciar);
          if (!aberto) return;
          const dados = await resposta.json().catch(() => null) as {
            chat?: ChatPublico;
            error?: { code?: string; message?: string; motivo?: string | null; ate?: string | null; nomeGuardado?: boolean };
          } | null;
          if (resposta.ok && dados?.chat) {
            enviar({ type: "final", chat: dados.chat });
          } else {
            enviar({
              type: "error",
              status: resposta.ok ? 502 : resposta.status,
              error: {
                // 499 é turno cancelado: vai sem mensagem de erro.
                code: dados?.error?.code ?? (resposta.status === 499 ? "CANCELADO" : "INTERNO"),
                message: dados?.error?.message ?? (resposta.status === 499 ? "" : "O servidor não concluiu a resposta. Tente de novo."),
                ...(dados?.error?.code === "BLOQUEIO" ? {
                  motivo: typeof dados.error.motivo === "string" ? dados.error.motivo : null,
                  ate: typeof dados.error.ate === "string" ? dados.error.ate : null,
                  ...(dados.error.nomeGuardado === true ? { nomeGuardado: true as const } : {}),
                } : {}),
              },
            });
          }
        } catch {
          if (aberto && !signal.aborted) {
            console.warn("[turno] fluxo interrompido por erro interno");
            enviar({ type: "error", status: 500, error: { code: "INTERNO", message: "O turno falhou. Tente de novo." } });
          }
        } finally {
          if (batimento) clearInterval(batimento);
          if (aberto) controlador.close();
          aberto = false;
        }
      })();
    },
    // O cliente fechou a conexão: o turno é abortado.
    cancel() {
      aberto = false;
      if (batimento) clearInterval(batimento);
      controle.abort();
    },
  });

  return new Response(corpo, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
