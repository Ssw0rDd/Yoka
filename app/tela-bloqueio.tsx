import { Clock3, LogOut } from "lucide-react";
import type { CSSProperties } from "react";
import { MarcaSelo } from "./componentes/marca";
import { sair } from "./entrar/acoes";
import { ALVO_FOCO_PAUSA, chaveDaPausa } from "@/lib/cliente/foco";
import { textoDaPausa } from "@/lib/identidade/pausa";
import { FocoDaPausa } from "./foco-pausa";
import { VoltaDaPausa, VerificarPausa } from "./volta-pausa";
import estilo from "./estados.module.css";

// Tela de conta bloqueada pela equipe. Fica no lugar do estúdio até o prazo vencer ou alguém soltar a conta.
export function TelaBloqueio({ motivo, ate }: { motivo: string | null; ate: string | null }) {
  const texto = textoDaPausa({ motivo, ate });
  return (
    <main
      id={ALVO_FOCO_PAUSA}
      tabIndex={-1}
      className={`pausa ${estilo.tela}`}
      aria-labelledby="pausa-titulo"
      aria-describedby="pausa-motivo pausa-prazo"
    >
      <FocoDaPausa chave={chaveDaPausa(motivo, ate)} />
      <VoltaDaPausa ate={ate} />
      <div className={estilo.miolo}>
        <span className={estilo.selo}><MarcaSelo /></span>
        <p className="loja-kicker y-entra" style={{ "--i": 1 } as CSSProperties}>Equipe Yoka</p>
        <h1 id="pausa-titulo" className={`${estilo.titulo} y-entra`} style={{ "--i": 2 } as CSSProperties}>{texto.titulo}</h1>
        <p id="pausa-motivo" className={`${estilo.motivo} y-entra`} style={{ "--i": 3 } as CSSProperties}>{texto.motivo}</p>
        <p id="pausa-prazo" className={`${estilo.prazo} y-entra`} style={{ "--i": 4 } as CSSProperties}>
          <Clock3 size={14} aria-hidden="true" />
          {texto.prazo}
        </p>
        <div className={`${estilo.acoes} y-entra`} style={{ "--i": 5 } as CSSProperties}>
          <VerificarPausa />
          <form action={sair}>
            <button type="submit" className="secundario">
              <LogOut size={16} aria-hidden="true" /> Sair
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
