import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { carregarElenco, normalizarNome } from "@/lib/elenco";
import { rotuloGenero } from "@/lib/categoria";
import { getTemporadaAtual } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Escapa um campo para CSV (padrão Excel pt-BR) e neutraliza injeção de
// fórmula: se o texto (vindo de inscrição pública) começar com = + - @ ou
// caracteres de controle, o Excel poderia executá-lo como fórmula. Prefixamos
// com apóstrofo para forçar o Excel a tratar como texto.
function cell(value: string | number | null | undefined): string {
  let s = (value ?? "").toString();
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  s = s.replace(/"/g, '""');
  return `"${s}"`;
}

function arquivo(s: string): string {
  return normalizarNome(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// Filtros (os mesmos da tela Gerenciar → Entre Empresas):
//   temporada = atual (padrão) | 2025 | todas
//   modalidade = nome da modalidade  (ou modality = id, formato antigo)
//   genero = masculino | feminino | sem
//   q = parte do nome
export async function GET(req: NextRequest) {
  // Dados sensíveis: só a comissão logada pode exportar.
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const temporada = sp.get("temporada") || "atual";
  const genero = sp.get("genero") || "";
  const q = normalizarNome(sp.get("q") || "");
  let modalidade = sp.get("modalidade") || "";
  const modalityId = sp.get("modality") || "";
  if (!modalidade && modalityId && modalityId !== "all") {
    modalidade =
      (
        await prisma.modality.findUnique({
          where: { id: modalityId },
          select: { name: true },
        })
      )?.name ?? "";
  }

  const [elenco, temporadaAtual] = await Promise.all([
    carregarElenco({ comHistoricoNaLista: temporada !== "atual" }),
    getTemporadaAtual(),
  ]);
  const linhas = elenco.itens.filter(
    (i) =>
      (temporada === "todas" || String(i.temporada) === temporada) &&
      (!modalidade || i.modalidade === modalidade) &&
      (!genero ||
        (genero === "sem" ? i.genero === null : i.genero === genero)) &&
      (!q || normalizarNome(i.nome).includes(q)),
  );

  const header = [
    "Nome",
    "Sexo",
    "Modalidade",
    "Posição / Info",
    "Contato",
    "Camisa",
    "Short",
    "Temporada",
  ];
  const rows = linhas.map((i) => [
    cell(i.nome),
    cell(i.genero ? rotuloGenero(i.genero) : ""),
    cell(i.modalidade),
    cell(i.info),
    cell(i.contato),
    cell(i.camisa),
    cell(i.short),
    cell(i.temporada === "atual" ? temporadaAtual : i.temporada),
  ]);

  // BOM (﻿) para o Excel abrir os acentos corretamente.
  const csv =
    "﻿" +
    [header.map(cell).join(";"), ...rows.map((cols) => cols.join(";"))].join(
      "\r\n",
    );

  const partes = [
    "elenco-unifique",
    temporada === "atual"
      ? String(temporadaAtual)
      : temporada === "todas"
        ? "todas-temporadas"
        : temporada,
    modalidade ? arquivo(modalidade) : "",
    genero === "masculino"
      ? "masculino"
      : genero === "feminino"
        ? "feminino"
        : "",
  ].filter(Boolean);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${partes.join("-")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
