import { DefaultSession } from "next-auth";

// Põe o id do usuário na sessão; quem preenche é o callback session de auth.ts.
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}
