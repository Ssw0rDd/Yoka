import { NextResponse } from "next/server";
import { auth } from "@/auth";

export const proxy = auth((req) => {
  const { pathname } = req.nextUrl;
  const aberto =
    pathname === "/entrar" ||
    pathname.startsWith("/entrar/senha") ||
    pathname.startsWith("/api/senha") ||
    pathname === "/api/conta/cadastro" ||
    pathname.startsWith("/api/auth") ||
    pathname === "/api/zpay/webhook" ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/d/") ||
    pathname.startsWith("/api/provas/") ||
    pathname.startsWith("/api/desafios/") ||
    pathname === "/admin" ||
    pathname.startsWith("/api/admin") ||
    pathname === "/icon.svg" ||
    pathname === "/robots.txt" ||
    pathname.startsWith("/opengraph-image") ||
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
