import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import type { NextAuthConfig } from "next-auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { emailLimpo } from "@/lib/identidade/conta";
import { permitir } from "@/lib/limite";

const providers: NextAuthConfig["providers"] = [
  Credentials({
    id: "conta",
    name: "E-mail",
    credentials: { email: { label: "E-mail", type: "email" }, senha: { label: "Senha", type: "password" } },
    authorize: async (credentials) => {
      const email = typeof credentials?.email === "string" ? emailLimpo(credentials.email) : null;
      const senha = typeof credentials?.senha === "string" ? credentials.senha : "";
      if (!email || !senha || senha.length > 72 || !permitir(`login-${email}`, 8)) return null;
      const diario = await diarioAtual();
      const conta = await diario.autenticar(email, senha);
      if (!conta) return null;
      return { id: conta.id, name: conta.nome, email: conta.email };
    },
  }),
];

if (process.env.YOKA_GOOGLE_BLOQUEADO !== "1" && process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  session: { strategy: "jwt" },
  pages: { signIn: "/entrar" },
  trustHost: true,
  callbacks: {
    async jwt({ token, user, account }) {
      const userId = account?.provider === "google" && account.providerAccountId
        ? `google-${account.providerAccountId}`
        : user?.id;
      if (userId) {
        return operacaoDoUsuario(userId, async () => {
          const diario = await diarioAtual();
          if (!account?.provider || (account.provider === "conta" && !diario.contaExiste(userId))) return null;
          try {
            await diario.garantirPessoaConfirmada({
              id: userId,
              email: user.email ?? "",
              nome: user.name ?? "Você",
              origem: account.provider === "conta" ? "conta" : "google",
            });
          } catch {
            return null;
          }
          token.sub = userId;
          token.epocaSessao = diario.epocaSessao(userId);
          return token;
        });
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const diario = await diarioAtual();
        const googleCortado = Boolean(process.env.YOKA_GOOGLE_BLOQUEADO === "1" && token.sub
          && diario.pessoaExistente(token.sub)?.origem === "google");
        session.user.id = token.sub && !googleCortado && diario.sessaoValida(token.sub, Number(token.epocaSessao ?? 0))
          ? token.sub
          : "";
      }
      return session;
    },
  },
});
