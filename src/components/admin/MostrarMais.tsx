"use client";

// Botão "Mostrar mais" das listas longas da comissão (desenhar centenas de
// cards de uma vez deixa a tela pesada no celular).
export default function MostrarMais({
  mostrando,
  total,
  onMais,
  passo = 50,
}: {
  mostrando: number;
  total: number;
  onMais: () => void;
  passo?: number;
}) {
  if (mostrando >= total) return null;
  return (
    <div className="flex flex-col items-center gap-1 pt-2">
      <button type="button" onClick={onMais} className="btn-claro min-h-[44px] px-6" data-mostrar-mais>
        Mostrar mais {Math.min(passo, total - mostrando)}
      </button>
      <span className="text-xs text-gray-400">
        Mostrando {mostrando} de {total}
      </span>
    </div>
  );
}
