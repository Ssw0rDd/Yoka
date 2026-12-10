"use client";

import type { ContaKafoxAdmin, SaudeModeloAdmin } from "./tipos";
import estilo from "./admin.module.css";

const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

type Marca = { texto: string; cor: string };

function Marcas({ itens }: { itens: Marca[] }) {
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {itens.map((item) => <span key={item.texto} className="y-badge" data-cor={item.cor}>{item.texto}</span>)}
    </span>
  );
}

function Titulo({ id, titulo, texto }: { id: string; titulo: string; texto: string }) {
  return (
    <div className={estilo.secaoTitulo}>
      <div>
        <h3 id={id} style={{ fontSize: 16, fontWeight: 700 }}>{titulo}</h3>
        <p>{texto}</p>
      </div>
    </div>
  );
}

function situacaoDaChave(item: ContaKafoxAdmin): Marca[] {
  const marcas: Marca[] = [];
  if (item.semCotaDoDiaAte) marcas.push({ texto: `Sem cota do dia até ${hora.format(item.semCotaDoDiaAte)}`, cor: "vermelho" });
  if (item.descansandoAte) marcas.push({ texto: `Descansando até ${hora.format(item.descansandoAte)}`, cor: "amarelo" });
  for (const { modelo, ate } of item.semCota) marcas.push({ texto: `Sem cota em ${modelo} até ${hora.format(ate)}`, cor: "laranja" });
  for (const { modelo, ate } of item.modelosDescansando) marcas.push({ texto: `${modelo} descansa até ${hora.format(ate)}`, cor: "amarelo" });
  if (item.reserva) marcas.unshift({ texto: "Reserva", cor: "azul" });
  return marcas.length ? marcas : [{ texto: "Livre", cor: "verde" }];
}

export function ContasKafox({ contas }: { contas: ContaKafoxAdmin[] }) {
  if (!contas.length) return null;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <Titulo
        id="titulo-contas-kafox"
        titulo="Contas e chaves da Kafox"
        texto="A cota grátis é da conta; o limite de pedidos, da chave. Conta de reserva só atende com todas as chaves da conta 1 recusadas. Memória do servidor: zera quando ele reinicia."
      />
      <div className={estilo.tabelaCaixa}>
        <div className={estilo.tabelaRolagem}>
          <table className={estilo.tabela} aria-labelledby="titulo-contas-kafox">
            <thead>
              <tr>
                <th scope="col">Conta</th>
                <th scope="col">Chave</th>
                <th scope="col">Envios na última hora</th>
                <th scope="col">Na fila</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {contas.map((item) => (
                <tr key={`${item.conta}-${item.chave}`}>
                  <td>Conta {item.conta}</td>
                  <td>{item.chave} de {item.chavesNaConta}</td>
                  <td>{inteiro.format(item.enviosUltimaHora)}</td>
                  <td>{inteiro.format(item.carga)}</td>
                  <td><Marcas itens={situacaoDaChave(item)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function situacaoDoModelo(item: SaudeModeloAdmin): Marca[] {
  if (item.quarentenaAte) return [{ texto: `Fora até ${hora.format(item.quarentenaAte)}`, cor: "vermelho" }];
  if (item.falhando) return [{ texto: "Falhando", cor: "amarelo" }];
  if (!item.tentativas) return [{ texto: "Sem dados", cor: "azul" }];
  return [{ texto: "Saudável", cor: "verde" }];
}

function textoDeContagem(contagem: Record<string, number>): string {
  const partes = Object.entries(contagem).sort((a, b) => b[1] - a[1]).map(([nome, vezes]) => `${nome} ${vezes}`);
  return partes.length ? partes.join(" · ") : "—";
}

function textoDeLatencia(medias: Record<string, number>): string {
  const partes = Object.entries(medias).map(([funcao, ms]) => `${funcao} ${decimal.format(ms / 1000)} s`);
  return partes.length ? partes.join(" · ") : "—";
}

export function SaudeDosModelos({ saude }: { saude: SaudeModeloAdmin[] }) {
  if (!saude.length) return null;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <Titulo
        id="titulo-saude-modelos"
        titulo="Saúde dos modelos agora"
        texto="Tentativas e latência dos últimos 10 minutos; a latência conta da saída do pedido, sem a fila. Modelo falhando ou lento vai para o fim da cadeia, e só o que falha por prazo, formato ou resposta vazia ganha prazo menor. Prazo ou formato duas vezes em 5 min tira o modelo por 3 min; prazo cortado pelo fim do tempo do turno não conta."
      />
      <div className={estilo.tabelaCaixa}>
        <div className={estilo.tabelaRolagem}>
          <table className={estilo.tabela} aria-labelledby="titulo-saude-modelos">
            <thead>
              <tr>
                <th scope="col">Modelo</th>
                <th scope="col">Tentativas</th>
                <th scope="col">Falhas</th>
                <th scope="col">Até o 1º pedaço</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {saude.map((item) => (
                <tr key={item.modelo}>
                  <td><code>{item.modelo}</code></td>
                  <td>{inteiro.format(item.tentativas)}</td>
                  <td>{item.falhas ? `${inteiro.format(item.falhas)} (${textoDeContagem(item.porCategoria)})` : "—"}</td>
                  <td>{textoDeLatencia(item.latenciaMs)}</td>
                  <td><Marcas itens={situacaoDoModelo(item)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
