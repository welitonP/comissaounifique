import { Shirt } from "lucide-react";
import { TAMANHOS } from "@/lib/tamanhos";

// Botões de tamanho (PP a XGG) para camisa e short. Rádio de verdade por
// baixo: obrigatório, funciona sem JavaScript e com teclado.
function Linha({ nome, titulo, icone }: { nome: string; titulo: string; icone: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
        {icone} {titulo} <span className="text-unifique-blue">*</span>
      </legend>
      <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
        {TAMANHOS.map((t) => (
          <label key={t} className="cursor-pointer">
            <input type="radio" name={nome} value={t} required className="peer sr-only" />
            <span className="flex h-12 items-center justify-center rounded-xl border-2 border-gray-200 font-display text-base font-bold text-gray-700 transition duration-200 hover:-translate-y-0.5 hover:border-unifique/40 peer-checked:border-unifique peer-checked:ring-4 peer-checked:ring-unifique/15 peer-checked:bg-unifique peer-checked:text-white peer-checked:shadow-lg peer-checked:shadow-unifique/20 peer-focus-visible:ring-4 peer-focus-visible:ring-unifique/25 dark:border-white/15 dark:text-gray-200 dark:peer-checked:border-unifique-blue dark:peer-checked:bg-unifique-blue dark:peer-checked:text-gray-950">
              {t}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Ícone simples de short (o lucide não tem).
function IconeShort() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" className="text-unifique-blue">
      <path d="M5 4h14l1.5 15h-6.5L12 11l-2 8H3.5Z" />
      <path d="M5 7.5h14" />
    </svg>
  );
}

export default function TamanhosUniforme() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-unifique dark:text-white">Tamanho do uniforme</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          A comissão usa para fazer o pedido dos uniformes. Na dúvida entre dois tamanhos, escolha o maior.
        </p>
      </div>
      <Linha nome="shirtSize" titulo="Camisa" icone={<Shirt size={18} className="text-unifique-blue" />} />
      <Linha nome="shortsSize" titulo="Short" icone={<IconeShort />} />
    </div>
  );
}
