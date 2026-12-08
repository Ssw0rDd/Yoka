import { freioBloqueio } from "@/lib/api/bloqueio";
import { muitos, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { EXAMES } from "@/lib/vestibular/catalogo";
import { dataDoExame, diasAte } from "@/lib/vestibular/dias";

export async function GET() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  if (!permitir(`vestibulares-${userId}`, 60)) return muitos("Muitas consultas seguidas. Espere um minuto.");
  const diario = await diarioAtual();
  const ajustes = diario.preparoAtual().datas;
  const agora = Date.now();
  const datas = Object.fromEntries(EXAMES.map((exame) => {
    const data = dataDoExame(exame, ajustes);
    return [exame.id, data ? { ...data, dias: diasAte(data.data, agora) } : null];
  }));
  return Response.json({ hoje: diaEmSaoPaulo(agora), datas }, { headers: { "Cache-Control": "private, no-store" } });
}
