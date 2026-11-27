import { prisma } from "./prisma";
import { temColunaGeneroElenco, temTabelaHistorico } from "./schema-check";
import { generoDoAtleta, infoSemGenero, type Genero } from "./categoria";

// Uma linha do elenco: uma pessoa em uma modalidade, numa temporada.
// temporada "atual" = o elenco que está sendo montado agora (Registration);
// um ano = histórico (AthleteHistory), só para consulta.
export type AtletaItem = {
  id: string;
  nome: string;
  genero: Genero | null;
  modalidade: string;
  ordem: number;
  info: string;
  contato: string;
  temporada: "atual" | number;
};

export type Elenco = {
  itens: AtletaItem[];
  temporadas: number[]; // anos que existem no histórico, do mais novo ao mais velho
  comGenero: boolean; // coluna de sexo do elenco existe (dá para gravar/corrigir)
  comHistorico: boolean; // tabela do histórico existe
};

export function normalizarNome(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export async function carregarElenco({
  comHistoricoNaLista = true,
} = {}): Promise<Elenco> {
  const [comGenero, comHistorico] = await Promise.all([
    temColunaGeneroElenco(),
    temTabelaHistorico(),
  ]);

  const ativos = await prisma.registration.findMany({
    include: { modality: { select: { name: true, order: true } } },
    ...(comGenero ? { omit: { gender: false } } : {}),
  });
  const itens: AtletaItem[] = ativos.map((r) => {
    const gender = (r as typeof r & { gender?: string | null }).gender ?? null;
    return {
      id: r.id,
      nome: r.companyName,
      genero: generoDoAtleta({
        gender,
        responsible: r.responsible,
        modalidade: r.modality.name,
      }),
      modalidade: r.modality.name,
      ordem: r.modality.order,
      info: infoSemGenero(r.responsible),
      contato: r.contact ?? "",
      temporada: "atual" as const,
    };
  });

  let temporadas: number[] = [];
  if (comHistorico) {
    const anos = await prisma.athleteHistory.groupBy({
      by: ["season"],
      orderBy: { season: "desc" },
    });
    temporadas = anos.map((a) => a.season);
    if (comHistoricoNaLista) {
      // Mesma ordem das modalidades de hoje (as que não existem mais vão no fim).
      const [mods, hist] = await Promise.all([
        prisma.modality.findMany({ select: { name: true, order: true } }),
        prisma.athleteHistory.findMany(),
      ]);
      const ordemPorNome = new Map(mods.map((m) => [m.name, m.order]));
      for (const h of hist) {
        itens.push({
          id: h.id,
          nome: h.name,
          genero: generoDoAtleta({
            gender: h.gender,
            responsible: h.info,
            modalidade: h.modalityName,
          }),
          modalidade: h.modalityName,
          ordem: ordemPorNome.get(h.modalityName) ?? 999,
          info: infoSemGenero(h.info),
          contato: h.contact ?? "",
          temporada: h.season,
        });
      }
    }
  }

  itens.sort(
    (a, b) =>
      a.ordem - b.ordem ||
      a.modalidade.localeCompare(b.modalidade, "pt-BR") ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
  return { itens, temporadas, comGenero, comHistorico };
}

// Em quais temporadas passadas cada pessoa jogou (pelo nome), para marcar os
// veteranos na lista de inscrições.
export async function temporadasPorPessoa(): Promise<Map<string, number[]>> {
  const mapa = new Map<string, number[]>();
  if (!(await temTabelaHistorico())) return mapa;
  const linhas = await prisma.athleteHistory.findMany({
    select: { name: true, season: true },
    distinct: ["name", "season"],
    orderBy: { season: "desc" },
  });
  for (const l of linhas) {
    const k = normalizarNome(l.name);
    const lista = mapa.get(k) ?? [];
    if (!lista.includes(l.season)) lista.push(l.season);
    mapa.set(k, lista);
  }
  return mapa;
}
