// Tipos mínimos do alias smtp-nodemailer, só o que envio.ts usa.
declare module "smtp-nodemailer" {
  const nodemailer: { createTransport: (opcoes: Record<string, unknown>) => {
    sendMail: (carta: Record<string, string>) => Promise<unknown>;
  } };
  export default nodemailer;
}
