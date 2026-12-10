import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { diarioAtual } from "@/lib/diario/arquivo";
import { usuarioId } from "@/lib/identidade/sessao";
import { enderecoPublico } from "./componentes/cartao-discord";
import { ScriptInline } from "./componentes/script-inline";
import "./globals.css";

const titulo = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-titulo", display: "swap" });
const texto = Geist({ subsets: ["latin"], variable: "--font-texto", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap", preload: false });

const enderecoDoSite = enderecoPublico();

export const metadata: Metadata = {
  title: { default: "Yoka · Tutor de IA para ENEM e vestibular", template: "%s · Yoka" },
  description: "Tutor de IA para ENEM e vestibular: explica com fonte, fecha cada dúvida com uma prova curta e tem simulado do dia e redação. Grátis para começar.",
  applicationName: "Yoka",
  metadataBase: enderecoDoSite ? new URL(enderecoDoSite) : undefined,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Yoka",
    title: "Yoka · Tutor de IA para ENEM e vestibular",
    description: "Tutor de IA para ENEM e vestibular: explica com fonte, fecha cada dúvida com uma prova curta e tem simulado do dia e redação. Grátis para começar.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const id = await usuarioId();
  const perfil = id ? (await diarioAtual()).lerPerfil(id) : null;
  return (
    <html
      lang="pt-BR"
      data-tema={perfil?.tema ?? "escuro"}
      data-letra={perfil?.letra ?? "m"}
      className={`${titulo.variable} ${texto.variable} ${mono.variable}`}
    >
      <body>
        <ScriptInline
          html={`(function () {
  var fixos = { bis_skin_checked: 1, bis_register: 1, "cz-shortcut-listen": 1 };
  function limpar(el) {
    if (!el || el.nodeType !== 1) return;
    for (var i = el.attributes.length - 1; i >= 0; i--) {
      var nome = el.attributes[i].name;
      if (fixos[nome] || nome.indexOf("__processed_") === 0 || nome.indexOf("data-cursor-") === 0) el.removeAttribute(nome);
    }
  }
  function varrer(raiz) {
    limpar(raiz);
    if (!raiz.querySelectorAll) return;
    var lista = raiz.querySelectorAll("*");
    for (var i = 0; i < lista.length; i++) limpar(lista[i]);
  }
  var obs = new MutationObserver(function (mudancas) {
    for (var i = 0; i < mudancas.length; i++) {
      var m = mudancas[i];
      if (m.type === "attributes") limpar(m.target);
      for (var j = 0; j < m.addedNodes.length; j++) varrer(m.addedNodes[j]);
    }
  });
  obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
  varrer(document.documentElement);
  window.addEventListener("load", function () { obs.disconnect(); }, { once: true });
})();`}
        />
        {children}
      </body>
    </html>
  );
}
