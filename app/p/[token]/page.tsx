import { notFound } from "next/navigation";
import { diarioAtual } from "@/lib/diario/arquivo";
import { itensPublicos } from "@/lib/prova/corrigir";
import { linkVigente } from "@/lib/prova/link";
import { hashDoToken, tokenLimpo } from "@/lib/prova/token";
import { FolhaPublica } from "./folha";

export const dynamic = "force-dynamic";

export default async function PaginaProva({ params }: { params: Promise<{ token: string }> }) {
  const token = tokenLimpo((await params).token);
  if (!token) notFound();
  const diario = await diarioAtual();
  // Só o hash do token fica gravado. Link inexistente, vencido ou revogado dá o mesmo 404.
  const achado = diario.acharLinkProva(hashDoToken(token));
  if (!achado) notFound();
  const { chat, link } = achado;
  if (!linkVigente(link)) notFound();
  const prova = chat.provas.find((item) => item.id === link.provaId);
  // Os itens saem do gabarito congelado no link, sem resposta nem explicação; aberta = ainda cabe entrega.
  return (
    <FolhaPublica
      token={token}
      titulo={chat.memory.subject}
      createdAt={prova?.createdAt ?? link.criadoEm}
      items={itensPublicos(link.gabarito)}
      aberta={link.tentativas.length < link.teto}
    />
  );
}
