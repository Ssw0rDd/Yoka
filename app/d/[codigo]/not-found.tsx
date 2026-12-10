import Link from "next/link";
import type { CSSProperties } from "react";
import { Marca } from "@/app/componentes/marca";
import estilo from "@/app/estados.module.css";

export default function SalaNaoEncontrada() {
  return (
    <main className={estilo.tela}>
      <div className={estilo.miolo}>
        <span className="y-entra"><Marca tamanho={30} /></span>
        <h1 className={`${estilo.titulo} y-entra`} style={{ "--i": 1 } as CSSProperties}>Essa sala de desafio não abre.</h1>
        <p className={`${estilo.texto} y-entra`} style={{ "--i": 2 } as CSSProperties}>Confira o código com quem abriu a sala: são 6 letras e números.</p>
        <div className={`${estilo.acoes} y-entra`} style={{ "--i": 3 } as CSSProperties}>
          <Link className="y-btn y-btn--primario y-btn--lg" href="/entrar">Conhecer a Yoka</Link>
        </div>
      </div>
    </main>
  );
}
