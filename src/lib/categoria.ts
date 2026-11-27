// Categoria (masculino/feminino) de quem se inscreve e de cada modalidade.
// A modalidade não tem campo próprio: a categoria sai do nome que a comissão
// cadastrou ("Futsal Masculino", "Vôlei Feminino"). Nome sem categoria, ou com
// "Misto", vale para todo mundo.

export type Genero = "masculino" | "feminino";

export const GENEROS: { valor: Genero; rotulo: string }[] = [
  { valor: "masculino", rotulo: "Masculino" },
  { valor: "feminino", rotulo: "Feminino" },
];

export function lerGenero(valor: unknown): Genero | null {
  const v = String(valor ?? "").trim().toLowerCase();
  return v === "masculino" || v === "feminino" ? v : null;
}

export function rotuloGenero(g: string | null | undefined): string {
  return g === "masculino" ? "Masculino" : g === "feminino" ? "Feminino" : "Não informado";
}

function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// null = aberta para todos (mista ou sem categoria no nome)
export function generoDaModalidade(nome: string): Genero | null {
  const n = normalizar(nome);
  if (/\bmist[oa]s?\b/.test(n)) return null;
  const masc = /\bmasc(ulino|ulina)?s?\b/.test(n);
  const fem = /\bfem(inino|inina)?s?\b/.test(n);
  if (masc && !fem) return "masculino";
  if (fem && !masc) return "feminino";
  return null;
}

// A pessoa dessa categoria pode marcar essa modalidade?
export function modalidadeServe(nome: string, genero: Genero | null): boolean {
  const g = generoDaModalidade(nome);
  return g === null || genero === null || g === genero;
}

// "Futsal Masculino" -> "Futsal" (para mostrar a categoria numa etiqueta à parte)
export function nomeSemCategoria(nome: string): string {
  const limpo = nome
    .replace(/\s*[-·(]?\s*\b(masculin[oa]s?|feminin[oa]s?|masc|fem)\b\.?\s*\)?\s*$/i, "")
    .trim();
  return limpo || nome;
}
