import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// O Next injeta scripts inline na hidratação, por isso 'unsafe-inline' em script-src.
// O ganho real está no resto: nada de frame, base, objeto, nem conexão para fora.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: false,
  agentRules: false,
  // Avisos de atualização de segurança do Next.
  experimental: { agentUpgrade: "security" },
  // Links de prova e códigos de sala aparecem no caminho; o log de requisições do dev não deve imprimi-los.
  logging: { incomingRequests: false },
  serverExternalPackages: ["nodemailer"],
  // O túnel rápido muda de nome. Sem isto, o modo dev recusa o JavaScript e a página não responde.
  allowedDevOrigins: ["127.0.0.1", "**.trycloudflare.com", "yoka.sword.wtf"],
  async headers() {
    const comuns = [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "microphone=(self), camera=()" },
    ];
    return [{ source: "/:path*", headers: comuns }];
  },
};

export default nextConfig;
