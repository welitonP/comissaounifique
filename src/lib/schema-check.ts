import { prisma } from "./prisma";

// As colunas do arquivo do regulamento (rulesData/rulesMime/rulesName) entram
// no banco por um SQL rodado à mão no Supabase. Enquanto ele não roda, as
// páginas não podem pedir essas colunas (o Prisma quebraria a página).
// Guardamos só o "sim": depois que as colunas existem, não consulta de novo.
let colunasOk = false;

export async function temColunasArquivoRegulamento(): Promise<boolean> {
  if (colunasOk) return true;
  try {
    const r = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_name = 'Tournament' AND column_name IN ('rulesData', 'rulesMime', 'rulesName')`;
    colunasOk = (r[0]?.n ?? 0) === 3;
  } catch {
    colunasOk = false;
  }
  return colunasOk;
}

// Mesma ideia para as colunas de e-mail das inscrições
// (scripts/email-e-limites.sql). Enquanto não existem, os formulários não
// pedem e-mail e nada é gravado nelas.
let emailOk = false;

export async function temColunasEmail(): Promise<boolean> {
  if (emailOk) return true;
  try {
    const r = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM information_schema.columns
      WHERE column_name = 'email' AND table_schema = current_schema()
        AND table_name IN ('TournamentSignup', 'TrainingSignup', 'Enrollment')`;
    emailOk = (r[0]?.n ?? 0) === 3;
  } catch {
    emailOk = false;
  }
  return emailOk;
}

// Coluna da categoria (masculino/feminino) da inscrição de atletas
// (scripts/inscricao-categoria.sql).
let generoOk = false;

export async function temColunaGenero(): Promise<boolean> {
  if (generoOk) return true;
  try {
    const r = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'Enrollment' AND column_name = 'gender'`;
    generoOk = (r[0]?.n ?? 0) === 1;
  } catch {
    generoOk = false;
  }
  return generoOk;
}

// Mesma coluna no elenco (Registration.gender), do mesmo SQL.
let generoElencoOk = false;

export async function temColunaGeneroElenco(): Promise<boolean> {
  if (generoElencoOk) return true;
  try {
    const r = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'Registration' AND column_name = 'gender'`;
    generoElencoOk = (r[0]?.n ?? 0) === 1;
  } catch {
    generoElencoOk = false;
  }
  return generoElencoOk;
}

// Tabela do histórico do elenco (AthleteHistory, do mesmo SQL).
let historicoOk = false;

export async function temTabelaHistorico(): Promise<boolean> {
  if (historicoOk) return true;
  try {
    const r = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_name = 'AthleteHistory'`;
    historicoOk = (r[0]?.n ?? 0) === 1;
  } catch {
    historicoOk = false;
  }
  return historicoOk;
}

// Tamanhos do uniforme: Enrollment.shortsSize, Registration.shirtSize e
// Registration.shortsSize (scripts/inscricao-tamanhos.sql).
let tamanhosOk = false;

export async function temColunasTamanho(): Promise<boolean> {
  if (tamanhosOk) return true;
  try {
    const r = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND ((table_name = 'Enrollment' AND column_name = 'shortsSize')
          OR (table_name = 'Registration' AND column_name IN ('shirtSize', 'shortsSize')))`;
    tamanhosOk = (r[0]?.n ?? 0) === 3;
  } catch {
    tamanhosOk = false;
  }
  return tamanhosOk;
}
