import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import type { NextAuthConfig } from "next-auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { emailLimpo } from "@/lib/identidade/conta";
import { permitir } from "@/lib/limite";

// Configuração do Auth.js: login por e-mail e senha, Google opcional e sessão em JWT.
const providers: NextAuthConfig["providers"] = [
  Credentials({
    id: "conta",
    name: "E-mail",
    credentials: { email: { label: "E-mail", type: "email" }, senha: { label: "Senha", type: "password" } },
    authorize: async (credentials) => {
      const email = typeof credentials?.email === "string" ? emailLimpo(credentials.email) : null;
      const senha = typeof credentials?.senha === "string" ? credentials.senha : "";
      // Mesmo teto de 72 do cadastro; o limite por e-mail freia tentativa de senha em série.
      if (!email || !senha || senha.length > 72 || !permitir(`login-${email}`, 8)) return null;
      const diario = await diarioAtual();
      const conta = await diario.autenticar(email, senha);
      if (!conta) return null;
      return { id: conta.id, name: conta.nome, email: conta.email };
    },
  }),
];

// Google só entra quando as duas variáveis existem e YOKA_GOOGLE_BLOQUEADO não está em 1.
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
      // Sem adapter, o Auth.js sorteia um id novo a cada login com Google; o sub do Google é o que não muda.
      const userId = account?.provider === "google" && account.providerAccountId
        ? `google-${account.providerAccountId}`
        : user?.id;
      if (userId) {
        // Só no login (user presente). Na fila do usuário para não recriar a pessoa no meio de uma exclusão.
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
          // A época sobe ao excluir a conta, trocar a senha ou revogar a sessão no painel; tokens antigos param de valer.
          token.epocaSessao = diario.epocaSessao(userId);
          return token;
        });
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        // Época vencida deixa o id vazio, e as rotas tratam como sessão ausente.
        // Com o Google bloqueado, quem entrou por ele antes também perde a sessão.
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
