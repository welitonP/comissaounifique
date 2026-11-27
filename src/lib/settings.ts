import { prisma } from "./prisma";

const INSCRICOES = "inscricoes_abertas";

export async function isInscricoesAbertas(): Promise<boolean> {
  const s = await prisma.setting.findUnique({ where: { key: INSCRICOES } });
  return s?.value === "1";
}

export async function setInscricoesAbertas(open: boolean): Promise<void> {
  await prisma.setting.upsert({
    where: { key: INSCRICOES },
    create: { key: INSCRICOES, value: open ? "1" : "0" },
    update: { value: open ? "1" : "0" },
  });
}


// Ano da temporada do Entre Empresas que está sendo montada (as inscrições de
// agora). Sem valor salvo: a partir de agosto já conta o ano seguinte, porque
// as inscrições abrem no fim do ano e o campeonato começa em fevereiro.
const TEMPORADA = "temporada_atual";

export function temporadaPadrao(agora = new Date()): number {
  const [ano, mes] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "numeric" })
    .formatToParts(agora)
    .filter((p) => p.type === "year" || p.type === "month")
    .map((p) => Number(p.value));
  return mes >= 8 ? ano + 1 : ano;
}

export function lerTemporada(valor: unknown): number | null {
  const n = Number(String(valor ?? "").trim());
  return Number.isInteger(n) && n >= 2015 && n <= 2100 ? n : null;
}

export async function getTemporadaAtual(): Promise<number> {
  const s = await prisma.setting.findUnique({ where: { key: TEMPORADA } });
  return lerTemporada(s?.value) ?? temporadaPadrao();
}

export async function setTemporadaAtual(ano: number): Promise<void> {
  await prisma.setting.upsert({
    where: { key: TEMPORADA },
    create: { key: TEMPORADA, value: String(ano) },
    update: { value: String(ano) },
  });
}
