import { ActionRow, Container, LinkButton, Section, TextDisplay, Thumbnail, toComponentEmbed } from "discord-component-embed";
import { ComponentEmbed } from "discord-component-embed/react";

// Card que o Discord mostra quando alguém cola o link do Yoka: logo, nome e os botões de entrar e abrir o chat.
// O Discord não roda JS, então isso precisa sair no HTML do servidor.

// Os links do card precisam ser absolutos; sem AUTH_URL válida, a página fica só com o preview comum.
export function enderecoPublico(): string | null {
  const bruto = (process.env.AUTH_URL || process.env.NEXTAUTH_URL || "").trim().replace(/\/+$/, "");
  try {
    const url = new URL(bruto);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function CartaoYoka({ base }: { base: string }) {
  return (
    <Container accentColor={0x7c3aed}>
      <Section accessory={<Thumbnail url={`${base}/yoka-logo.png`} description="Logo do Yoka" />}>
        <TextDisplay>
          # Yoka{"\n"}
          Um site open source para estudantes perdidos.
        </TextDisplay>
        <TextDisplay>-# Tutor com IA que pergunta antes de explicar.</TextDisplay>
      </Section>
      <ActionRow>
        <LinkButton url={`${base}/entrar`} label="Entrar" />
        <LinkButton url={`${base}/`} label="Abrir chat" />
      </ActionRow>
    </Container>
  );
}

export function CartaoDiscord() {
  const base = enderecoPublico();
  if (!base) return null;
  const cartao = <CartaoYoka base={base} />;
  // Card inválido o Discord ignora em silêncio; aqui ele derrubaria a página. Na dúvida, não sai.
  try {
    toComponentEmbed(cartao);
  } catch {
    return null;
  }
  return <ComponentEmbed>{cartao}</ComponentEmbed>;
}
