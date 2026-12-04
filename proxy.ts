import { NextResponse } from "next/server";
import { auth } from "@/auth";

// Porteiro das rotas: sem sessão, API recebe 401 e página vai para /entrar.
export const proxy = auth((req) => {
  const { pathname } = req.nextUrl;
  const aberto =
    pathname === "/entrar" ||
    pathname.startsWith("/entrar/senha") ||
    pathname.startsWith("/api/senha") ||
    pathname === "/api/conta/cadastro" ||
    pathname.startsWith("/api/auth") ||
    pathname === "/api/zpay/webhook" ||
    // Prova por link (/p) e sala de desafio (/d) valem sem conta; o token ou o código é que protege.
    pathname.startsWith("/p/") ||
    pathname.startsWith("/d/") ||
    pathname.startsWith("/api/provas/") ||
    pathname.startsWith("/api/desafios/") ||
    // O painel fica fora daqui porque ele mesmo responde 404 a quem não é admin.
    pathname === "/admin" ||
    pathname.startsWith("/api/admin") ||
    pathname === "/icon.svg" ||
    // O Discord baixa o logo do card sem sessão.
    pathname === "/yoka-logo.png";
  if (req.auth || aberto) return;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: { code: "NAO_AUTENTICADO", message: "Entre para continuar." } },
      { status: 401 },
    );
  }
  return NextResponse.redirect(new URL("/entrar", req.nextUrl));
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
