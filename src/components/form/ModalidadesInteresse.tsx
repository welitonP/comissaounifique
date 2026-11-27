"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Mars, Users, Venus } from "lucide-react";
import IconeEsporte from "@/components/IconeEsporte";
import type { Genero } from "@/lib/categoria";

export type ModalidadeOpcao = {
  id: string;
  nome: string; // nome completo cadastrado ("Futsal Masculino")
  base: string; // sem a categoria ("Futsal")
  genero: Genero | null; // null = mista / aberta a todos
  descricao: string | null;
};

// Lista de modalidades do Entre Empresas para marcar interesse. Lê a categoria
// escolhida na etapa anterior (campo "gender") e mostra só as modalidades que
// servem para ela: as da categoria e as mistas. Quem troca de categoria perde
// as marcações que deixaram de valer, para nada escondido ir junto no envio.
export default function ModalidadesInteresse({ modalidades }: { modalidades: ModalidadeOpcao[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [genero, setGenero] = useState<Genero | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [aviso, setAviso] = useState(false);

  const visiveis = modalidades.filter((m) => m.genero === null || genero === null || m.genero === genero);
  const escondidas = modalidades.length - visiveis.length;

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const ler = () => {
      const g = form.querySelector<HTMLInputElement>('input[name="gender"]:checked')?.value;
      setGenero(g === "masculino" || g === "feminino" ? g : null);
    };
    ler();
    const aoEnviar = (e: SubmitEvent) => {
      if (!form.querySelector('input[name="modalidades"]:checked')) {
        e.preventDefault();
        setAviso(true);
        ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    // Em formulário com etapas: não deixa avançar sem marcar nada.
    const etapa = ref.current?.closest("[data-etapa]");
    const aoValidar = (e: Event) => {
      if (!form.querySelector('input[name="modalidades"]:checked')) {
        e.preventDefault();
        setAviso(true);
      }
    };
    form.addEventListener("change", ler);
    form.addEventListener("submit", aoEnviar);
    etapa?.addEventListener("validar-etapa", aoValidar);
    return () => {
      form.removeEventListener("change", ler);
      form.removeEventListener("submit", aoEnviar);
      etapa?.removeEventListener("validar-etapa", aoValidar);
    };
  }, []);

  // Trocou a categoria: desmarca o que não serve mais.
  useEffect(() => {
    const validas = new Set(visiveis.map((m) => m.id));
    setMarcadas((prev) => {
      const n = new Set([...prev].filter((id) => validas.has(id)));
      return n.size === prev.size ? prev : n;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genero]);

  function alternar(id: string) {
    setMarcadas((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      if (n.size > 0) setAviso(false);
      return n;
    });
  }

  // avisa o resumo (e quem mais estiver ouvindo) que a seleção mudou
  useEffect(() => {
    ref.current?.dispatchEvent(new Event("change", { bubbles: true }));
  }, [marcadas]);

  if (modalidades.length === 0) {
    return <p className="vazio">A comissão ainda não cadastrou as modalidades. Volte em breve!</p>;
  }

  return (
    <div ref={ref}>
      {genero && (
        <p className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-gray-600 dark:text-gray-300">
          {genero === "feminino" ? <Venus size={16} className="text-pink-500" /> : <Mars size={16} className="text-unifique-blue" />}
          Mostrando as modalidades <strong>{genero === "feminino" ? "femininas" : "masculinas"}</strong> e as mistas.
          {escondidas > 0 && <span className="text-gray-400">({escondidas} da outra categoria ficaram de fora)</span>}
        </p>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2">
        {visiveis.map((m, i) => {
          const on = marcadas.has(m.id);
          return (
            <label
              key={m.id}
              className="modalidade-card group cursor-pointer"
              style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}
            >
              {/* o checkbox real fica invisível; o cartão inteiro é o botão */}
              <input
                type="checkbox"
                name="modalidades"
                value={m.id}
                checked={on}
                onChange={() => alternar(m.id)}
                data-nome={m.nome}
                className="peer sr-only"
              />
              <span
                className={`relative flex h-full items-center gap-3 rounded-2xl border-2 p-3 transition duration-200 peer-focus-visible:ring-4 peer-focus-visible:ring-unifique/25 ${
                  on
                    ? "border-unifique bg-unifique-light/70 shadow-md shadow-unifique/10 dark:border-unifique-blue dark:bg-unifique-blue/10"
                    : "border-gray-200 bg-white hover:-translate-y-0.5 hover:border-unifique/40 hover:shadow-sm dark:border-white/10 dark:bg-gray-900 dark:hover:border-unifique-blue/40"
                }`}
              >
                <span
                  className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl transition duration-300 ${
                    on ? "manter-claro scale-105 bg-white shadow-sm" : "bg-gray-50 group-hover:rotate-[-8deg] dark:bg-white/5"
                  }`}
                >
                  <IconeEsporte nome={m.nome} className="h-8 w-8" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-bold leading-tight text-gray-900 dark:text-white">{m.base}</span>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      m.genero === "feminino"
                        ? "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300"
                        : m.genero === "masculino"
                          ? "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    }`}
                  >
                    {m.genero === "feminino" ? <Venus size={11} /> : m.genero === "masculino" ? <Mars size={11} /> : <Users size={11} />}
                    {m.genero === "feminino" ? "Feminino" : m.genero === "masculino" ? "Masculino" : "Misto / aberto"}
                  </span>
                  {m.descricao && (
                    <span className="mt-1 line-clamp-2 block text-xs text-gray-500 dark:text-gray-400">{m.descricao}</span>
                  )}
                </span>
                <span
                  className={`flex h-7 w-7 flex-none items-center justify-center rounded-full border-2 transition duration-200 ${
                    on
                      ? "check-pop border-unifique bg-unifique text-white dark:border-unifique-blue dark:bg-unifique-blue"
                      : "border-gray-300 text-transparent dark:border-white/25"
                  }`}
                  aria-hidden="true"
                >
                  <Check size={16} strokeWidth={3} />
                </span>
              </span>
            </label>
          );
        })}
      </div>

      <div
        className={`mt-3 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
          aviso
            ? "tremer bg-red-50 font-semibold text-red-700 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-300"
            : "bg-gray-50 text-gray-600 dark:bg-white/5 dark:text-gray-300"
        }`}
        aria-live="polite"
      >
        <span>
          {aviso
            ? "Marque pelo menos uma modalidade para continuar."
            : marcadas.size === 0
              ? "Toque nas modalidades que você tem interesse. Pode marcar quantas quiser."
              : `${marcadas.size} modalidade${marcadas.size === 1 ? "" : "s"} marcada${marcadas.size === 1 ? "" : "s"}`}
        </span>
        {marcadas.size > 0 && (
          <span key={marcadas.size} className="check-pop flex h-7 min-w-7 items-center justify-center rounded-full bg-unifique px-2 font-display font-bold text-white">
            {marcadas.size}
          </span>
        )}
      </div>
    </div>
  );
}
