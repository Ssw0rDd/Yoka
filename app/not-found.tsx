import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Marca } from "./componentes/marca";
import estilo from "./estados.module.css";

export default function NaoEncontrada() {
  return (
    <main className={estilo.tela}>
      <div className={estilo.miolo}>
        <span className="y-entra"><Marca tamanho={30} /></span>
        <p className={estilo.numero} aria-label="404">
          <span aria-hidden="true">4</span>
          <span className={estilo.ponto} aria-hidden="true" />
          <span aria-hidden="true">4</span>
        </p>
        <h1 className={`${estilo.titulo} y-entra`} style={{ "--i": 3 } as CSSProperties}>Essa página não está no caderno.</h1>
        <p className={`${estilo.texto} y-entra`} style={{ "--i": 4 } as CSSProperties}>O endereço não abre um chat, uma prova nem um plano.</p>
        <div className={`${estilo.acoes} y-entra`} style={{ "--i": 5 } as CSSProperties}>
          <Link className="y-btn y-btn--primario y-btn--lg" href="/">
            <ArrowLeft size={17} aria-hidden="true" /> Voltar ao estudo
          </Link>
        </div>
      </div>
    </main>
  );
}
