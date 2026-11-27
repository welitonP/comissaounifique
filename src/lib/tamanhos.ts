// Tamanhos do uniforme (camisa e short) do Entre Empresas.

export const TAMANHOS = ["PP", "P", "M", "G", "GG", "XG", "XGG"] as const;
export type Tamanho = (typeof TAMANHOS)[number];

export function lerTamanho(valor: unknown): Tamanho | null {
  const v = String(valor ?? "").trim().toUpperCase();
  return (TAMANHOS as readonly string[]).includes(v) ? (v as Tamanho) : null;
}

// Texto curto para a Posição/Info quando o banco ainda não tem as colunas
// próprias: "Camisa M · Short G".
export function textoTamanhos(camisa: string | null | undefined, short: string | null | undefined): string {
  return [camisa ? `Camisa ${camisa}` : "", short ? `Short ${short}` : ""].filter(Boolean).join(" · ");
}

// Lê "Camisa M" / "Short G" de um texto livre (o caminho acima, ao contrário).
export function tamanhosDoTexto(texto: string | null | undefined): { camisa: Tamanho | null; short: Tamanho | null } {
  const t = texto ?? "";
  return {
    camisa: lerTamanho(/\bcamisa\s+(\w+)/i.exec(t)?.[1]),
    short: lerTamanho(/\bshorts?\s+(\w+)/i.exec(t)?.[1]),
  };
}

// Tira "Camisa M" e "Short G" da Posição/Info (quando já aparecem em coluna própria).
export function semTamanhos(texto: string): string {
  return texto
    .replace(/\s*(·\s*)?\b(camisa|shorts?)\s+(PP|P|M|G|GG|XG|XGG)\b\s*/gi, " · ")
    .replace(/^[\s·]+|[\s·]+$/g, "")
    .replace(/\s*·\s*(·\s*)+/g, " · ");
}

// Contagem por tamanho, na ordem PP..XGG (só os que aparecem).
export function contarTamanhos(lista: (string | null)[]): { tamanho: Tamanho; n: number }[] {
  return TAMANHOS.map((t) => ({ tamanho: t, n: lista.filter((x) => x === t).length })).filter((x) => x.n > 0);
}

// Tamanhos de uma inscrição: colunas próprias ou, antes do SQL do short, os
// dois juntos no campo da camisa ("M · Short G").
export function tamanhosDaInscricao(
  shirtSize: string | null | undefined,
  shortsSize: string | null | undefined,
): { camisa: Tamanho | null; short: Tamanho | null } {
  return {
    camisa: lerTamanho(shirtSize) ?? tamanhosDoTexto(`Camisa ${shirtSize ?? ""}`).camisa,
    short: lerTamanho(shortsSize) ?? tamanhosDoTexto(shirtSize).short,
  };
}
