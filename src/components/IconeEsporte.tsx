import { Bike, Crown, Footprints, Spade, Trophy, Waves } from "lucide-react";
import { Bola, bolaDaModalidade } from "@/components/anim/Bolas";

// Ícone do esporte a partir do nome da modalidade: a bola desenhada quando o
// esporte tem bola (futsal, vôlei, basquete...) e um ícone para os outros
// (corrida, truco, xadrez...). Cadastrou "Basquete 3x3", aparece a de basquete.
function normalizar(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export default function IconeEsporte({ nome, tamanho = 28, className = "" }: { nome: string; tamanho?: number; className?: string }) {
  const bola = bolaDaModalidade(nome);
  if (bola) {
    return <Bola tipo={bola} className={className} />;
  }
  const n = normalizar(nome);
  const Icone = /corrida|caminhada|maratona|atletismo|rustica/.test(n)
    ? Footprints
    : /truco|carta|poker|canastra|buraco/.test(n)
      ? Spade
      : /xadrez|dama/.test(n)
        ? Crown
        : /natacao|nado|aquat/.test(n)
          ? Waves
          : /ciclismo|bike|pedal/.test(n)
            ? Bike
            : Trophy;
  return <Icone size={Math.round(tamanho * 0.72)} strokeWidth={2.2} className={`text-unifique dark:text-unifique-blue ${className}`} />;
}
