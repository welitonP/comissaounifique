import { prisma } from "./prisma";
import { temColunaGeneroElenco, temColunasTamanho, temTabelaHistorico } from "./schema-check";
import { lerTamanho, semTamanhos, tamanhosDoTexto, type Tamanho } from "./tamanhos";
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
  camisa: Tamanho | null;
  short: Tamanho | null;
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
  const [comGenero, comHistorico, comTamanho] = await Promise.all([
    temColunaGeneroElenco(),
    temTabelaHistorico(),
    temColunasTamanho(),
  ]);

  const ativos = (await prisma.registration.findMany({
    include: { modality: { select: { name: true, order: true } } },
    omit: { gender: !comGenero, shirtSize: !comTamanho, shortsSize: !comTamanho },
  })) as (Awaited<ReturnType<typeof prisma.registration.findMany>>[number] & {
    modality: { name: string; order: number };
    gender?: string | null;
    shirtSize?: string | null;
    shortsSize?: string | null;
  })[];
  const itens: AtletaItem[] = ativos.map((r) => {
    // Tamanhos: colunas próprias ou, antes do SQL, escritos na Posição/Info.
    const doTexto = tamanhosDoTexto(r.responsible);
    return {
      id: r.id,
      nome: r.companyName,
      genero: generoDoAtleta({
        gender: r.gender ?? null,
        responsible: r.responsible,
        modalidade: r.modality.name,
      }),
      modalidade: r.modality.name,
      ordem: r.modality.order,
      info: semTamanhos(infoSemGenero(r.responsible)),
      contato: r.contact ?? "",
      camisa: lerTamanho(r.shirtSize) ?? doTexto.camisa,
      short: lerTamanho(r.shortsSize) ?? doTexto.short,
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
          info: semTamanhos(infoSemGenero(h.info)),
          contato: h.contact ?? "",
          camisa: tamanhosDoTexto(h.info).camisa,
          short: tamanhosDoTexto(h.info).short,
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
