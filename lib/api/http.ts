// Toda rota responde erro no mesmo formato: { error: { code, message } }.
// code é para o código decidir; message é para a pessoa ler.
export type CodigoErro =
  | "NAO_AUTENTICADO"
  | "NAO_ENCONTRADO"
  | "PEDIDO_INVALIDO"
  | "CONFLITO"
  | "LIMITE"
  | "CONTA_MODELO"
  | "MODELO_INDISPONIVEL"
  | "SEM_PROVA"
  | "VOZ_INDISPONIVEL"
  | "IMAGEM_RECUSADA"
  | "BLOQUEIO"
  | "MANUTENCAO"
  // O plano ou a configuração do serviço não permite a escolha (ex.: modelo acima do plano).
  | "PROIBIDO"
  | "INTERNO";

export type CorpoErro = { error: { code: CodigoErro; message: string } };

export function falha(status: number, code: CodigoErro, message: string): Response {
  return Response.json({ error: { code, message } } satisfies CorpoErro, { status });
}

export const semSessao = () => falha(401, "NAO_AUTENTICADO", "Entre para continuar.");
export const naoEncontrado = (oque = "Chat") => falha(404, "NAO_ENCONTRADO", `${oque} não encontrado.`);
export const invalido = (mensagem = "Pedido incompleto.") => falha(400, "PEDIDO_INVALIDO", mensagem);
export const muitos = (mensagem: string) => falha(429, "LIMITE", mensagem);

export async function corpoJson(req: Request): Promise<unknown> {
  // Desenhos podem ter até 80 mil coordenadas; os demais pedidos são menores.
  const limitado = await corpoComTeto(req, 3 * 1024 * 1024).catch(() => null);
  return limitado?.json().catch(() => null) ?? null;
}

// Lê no máximo `teto` bytes antes de invocar parsers que materializam o corpo inteiro.
// O Content-Length adianta a recusa, mas o stream continua sendo a fonte da verdade.
export async function corpoComTeto(req: Request, teto: number): Promise<Request | null> {
  const anunciado = Number(req.headers.get("content-length"));
  if (Number.isFinite(anunciado) && anunciado > teto) return null;

  const leitor = req.body?.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  if (leitor) {
    try {
      while (true) {
        const { done, value } = await leitor.read();
        if (done) break;
        total += value.byteLength;
        if (total > teto) {
          await leitor.cancel().catch(() => {});
          return null;
        }
        partes.push(value);
      }
    } finally {
      leitor.releaseLock();
    }
  }

  const bytes = new Uint8Array(total);
  let cursor = 0;
  for (const parte of partes) {
    bytes.set(parte, cursor);
    cursor += parte.byteLength;
  }
  // Devolve um Request novo com o corpo já em memória; o original não pode ser lido de novo.
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  return new Request(req.url, { method: req.method, headers, body: bytes });
}
