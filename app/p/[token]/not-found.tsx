import Link from "next/link";
import type { CSSProperties } from "react";
import { Marca } from "@/app/componentes/marca";
import estilo from "@/app/estados.module.css";

export default function ProvaNaoEncontrada() {
  return (
    <main className={estilo.tela}>
      <div className={estilo.miolo}>
        <span className="y-entra"><Marca tamanho={30} /></span>
        <h1 className={`${estilo.titulo} y-entra`} style={{ "--i": 1 } as CSSProperties}>Esse link de prova não abre mais.</h1>
        <p className={`${estilo.texto} y-entra`} style={{ "--i": 2 } as CSSProperties}>Ele pode ter vencido, sido trocado por quem o criou ou estar digitado errado.</p>
        <div className={`${estilo.acoes} y-entra`} style={{ "--i": 3 } as CSSProperties}>
          <Link className="y-btn y-btn--primario y-btn--lg" href="/entrar">Conhecer a Yoka</Link>
        </div>
      </div>
    </main>
  );
}
