import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { temColunaGenero, temColunasEmail, temColunasTamanho } from "@/lib/schema-check";
import { tamanhosDaInscricao } from "@/lib/tamanhos";
import { rotuloGenero } from "@/lib/categoria";

export const dynamic = "force-dynamic";

// Mesmo cuidado das outras planilhas: CSV do Excel pt-BR, com proteção contra
// fórmula injetada (texto vindo de inscrição pública).
function cell(value: string | null | undefined): string {
  let s = (value ?? "").toString();
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  s = s.replace(/"/g, '""');
  return `"${s}"`;
}

// "27/11/2026 09:01" no fuso de SC: o Excel reconhece e ordena como data.
function dataPlanilha(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(d)
    .replace(",", "");
}

const SITUACAO: Record<string, string> = { pendente: "Em análise", aprovada: "Aprovada", recusada: "Recusada" };

// Planilha das inscrições do Entre Empresas: uma linha por pessoa e uma
// coluna por modalidade ("Sim" onde ela marcou interesse), para filtrar no
// Excel. Filtros opcionais: ?modalidade=<id> e ?categoria=masculino|feminino.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const [comEmail, comGenero, comTamanho] = await Promise.all([
    temColunasEmail(),
    temColunaGenero(),
    temColunasTamanho(),
  ]);
  const modalidade = req.nextUrl.searchParams.get("modalidade") || "";
  const categoria = req.nextUrl.searchParams.get("categoria") || "";

  const [modalidades, lidas] = await Promise.all([
    prisma.modality.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    prisma.enrollment.findMany({
      where: { status: { not: "recusada" } },
      orderBy: { createdAt: "asc" },
      omit: { email: !comEmail, gender: !comGenero, shortsSize: !comTamanho },
    }),
  ]);
  const inscricoes = (lidas as (typeof lidas[number] & { email?: string | null; gender?: string | null; shortsSize?: string | null })[]).filter(
    (e) =>
      (!modalidade || e.modalityIds.split(",").includes(modalidade)) &&
      (!categoria || e.gender === categoria),
  );

  const header = [
    "Nome",
    ...(comEmail ? ["E-mail"] : []),
    ...(comGenero ? ["Categoria"] : []),
    "WhatsApp",
    "Camisa",
    "Short",
    "Situação",
    "Inscrito em",
    "Modalidades",
    ...modalidades.map((m) => m.name),
  ];
  const rows = inscricoes.map((e) => {
    const ids = new Set(e.modalityIds.split(","));
    const tam = tamanhosDaInscricao(e.shirtSize, e.shortsSize);
    return [
      cell(e.name),
      ...(comEmail ? [cell(e.email)] : []),
      ...(comGenero ? [cell(e.gender ? rotuloGenero(e.gender) : "")] : []),
      cell(e.phone || e.contact),
      cell(tam.camisa),
      cell(tam.short),
      cell(SITUACAO[e.status] ?? e.status),
      cell(dataPlanilha(e.createdAt)),
      cell(e.modalityNames),
      ...modalidades.map((m) => cell(ids.has(m.id) ? "Sim" : "")),
    ];
  });

  const csv = "﻿" + [header.map(cell).join(";"), ...rows.map((cols) => cols.join(";"))].join("\r\n");
  const hoje = new Date().toISOString().slice(0, 10);
  const nomeMod = modalidades.find((m) => m.id === modalidade)?.name;
  const sufixo = nomeMod ? `-${nomeMod.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}` : "";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="inscricoes-entre-empresas${sufixo}-${hoje}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
