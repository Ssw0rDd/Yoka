import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { diarioAtual } from "@/lib/diario/arquivo";
import { usuarioId } from "@/lib/identidade/sessao";
import { enderecoPublico } from "./componentes/cartao-discord";
import "./globals.css";

// Bricolage Grotesque dá voz à marca e aos títulos; Geist lê bem em tela, em texto corrido e em botão;
// Geist Mono marca números, rótulos e código. As três são abertas (OFL).
const titulo = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-titulo", display: "swap" });
const texto = Geist({ subsets: ["latin"], variable: "--font-texto", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap" });

const enderecoDoSite = enderecoPublico();

// Open Graph é o preview padrão (WhatsApp, Twitter etc.); no Discord o card de /entrar fica por cima.
export const metadata: Metadata = {
  title: "Yoka",
  description: "Um tutor que pergunta antes de explicar.",
  applicationName: "Yoka",
  metadataBase: enderecoDoSite ? new URL(enderecoDoSite) : undefined,
  openGraph: {
    title: "Yoka",
    description: "Um site open source para estudantes perdidos.",
    siteName: "Yoka",
    images: [{ url: "/yoka-logo.png", width: 512, height: 512, alt: "Logo do Yoka" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

// Tema e tamanho de letra saem do perfil já no HTML do servidor, para a página não piscar no tema errado.
export default async function RootLayout({ children }: { children: ReactNode }) {
  const id = await usuarioId();
  const perfil = id ? (await diarioAtual()).lerPerfil(id) : null;
  // O script inline tira atributos que extensões (Bitdefender, ColorZilla e outras) injetam no DOM antes da
  // hidratação; sem isso o React acusa diferença entre servidor e cliente. Para de observar depois do load.
  return (
    <html
      lang="pt-BR"
      data-tema={perfil?.tema ?? "escuro"}
      data-letra={perfil?.letra ?? "m"}
      className={`${titulo.variable} ${texto.variable} ${mono.variable}`}
    >
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function () {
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
})();`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
