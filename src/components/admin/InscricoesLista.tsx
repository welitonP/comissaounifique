"use client";

import { useEffect, useMemo, useState } from "react";
import MostrarMais from "@/components/admin/MostrarMais";
import { Check, Mail, Mars, Medal, MessageCircle, Search, Shirt, Venus, X } from "lucide-react";
import { approveEnrollment, deleteEnrollment, rejectEnrollment } from "@/lib/actions";
import ConfirmButton from "@/components/ConfirmButton";

export type InscricaoItem = {
  id: string;
  nome: string;
  email: string | null;
  fone: string | null;
  genero: string | null;
  camisa: string | null;
  short: string | null;
  modalidades: { id: string; nome: string }[];
  status: string;
  quando: string;
  jaJogou: number[]; // temporadas passadas em que a pessoa esteve no elenco
};

const SITUACOES = [
  { valor: "pendente", rotulo: "Em análise" },
  { valor: "aprovada", rotulo: "Aprovadas" },
  { valor: "recusada", rotulo: "Recusadas" },
  { valor: "todas", rotulo: "Todas" },
];

function normalizar(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function linkWhatsApp(fone: string): string | null {
  const d = fone.replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

// Lista das inscrições com busca e filtros (modalidade, categoria, situação).
export default function InscricoesLista({
  itens,
  modalidades,
  modalidadeInicial = "",
  comGenero,
}: {
  itens: InscricaoItem[];
  modalidades: { id: string; nome: string }[];
  modalidadeInicial?: string;
  comGenero: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [mod, setMod] = useState(modalidadeInicial);
  const [cat, setCat] = useState("todas");
  const [sit, setSit] = useState(itens.some((i) => i.status === "pendente") ? "pendente" : "todas");
  const [limite, setLimite] = useState(50);
  // Mudou o filtro: volta a mostrar só os primeiros.
  useEffect(() => setLimite(50), [busca, mod, cat, sit]);

  const filtrados = useMemo(() => {
    const q = normalizar(busca.trim());
    return itens.filter(
      (i) =>
        (sit === "todas" || i.status === sit) &&
        (cat === "todas" || i.genero === cat) &&
        (!mod || i.modalidades.some((m) => m.id === mod)) &&
        (!q || normalizar(i.nome).includes(q) || (i.email ?? "").includes(q)),
    );
  }, [itens, busca, mod, cat, sit]);

  const contar = (s: string) => (s === "todas" ? itens.length : itens.filter((i) => i.status === s).length);
  const chip = (ativo: boolean) =>
    `inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
      ativo
        ? "bg-unifique text-white shadow-sm dark:bg-unifique-blue dark:text-gray-950"
        : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-300 dark:ring-white/10"
    }`;

  return (
    <section className="space-y-3">
      {/* Situação */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Situação">
        {SITUACOES.map((s) => (
          <button key={s.valor} type="button" onClick={() => setSit(s.valor)} className={chip(sit === s.valor)}>
            {s.rotulo}
            <span className={`rounded-full px-1.5 text-xs ${sit === s.valor ? "bg-white/20" : "bg-gray-100 dark:bg-white/10"}`}>
              {contar(s.valor)}
            </span>
          </button>
        ))}
      </div>

      {/* Busca e filtros */}
      <div className="cartao grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative block">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar por nome ou e-mail"
            placeholder="Buscar por nome ou e-mail"
            className="campo pl-9"
          />
        </label>
        <select value={mod} onChange={(e) => setMod(e.target.value)} aria-label="Filtrar por modalidade" className="campo">
          <option value="">Todas as modalidades</option>
          {modalidades.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </select>
        {comGenero && (
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrar por categoria" className="campo">
            <option value="todas">Masculino e Feminino</option>
            <option value="masculino">Só Masculino</option>
            <option value="feminino">Só Feminino</option>
          </select>
        )}
      </div>

      <p className="text-sm text-gray-500 dark:text-gray-400">
        {filtrados.length === itens.length
          ? `${itens.length} inscrição(ões) no total`
          : `Mostrando ${filtrados.length} de ${itens.length}`}
        {(busca || mod || cat !== "todas") && (
          <button
            type="button"
            onClick={() => {
              setBusca("");
              setMod("");
              setCat("todas");
            }}
            className="ml-2 font-semibold text-unifique-blue hover:underline"
          >
            limpar filtros
          </button>
        )}
      </p>

      {filtrados.length === 0 ? (
        <p className="vazio">Nenhuma inscrição com esses filtros.</p>
      ) : (
        <ul className="space-y-2.5">
          {filtrados.slice(0, limite).map((i) => {
            const wa = i.fone ? linkWhatsApp(i.fone) : null;
            return (
              <li key={i.id} data-inscricao className="cartao">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-display font-bold text-gray-900 dark:text-white">
                      {i.nome}
                      {i.genero && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            i.genero === "feminino"
                              ? "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300"
                              : "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                          }`}
                        >
                          {i.genero === "feminino" ? <Venus size={11} /> : <Mars size={11} />}
                          {i.genero === "feminino" ? "Feminino" : "Masculino"}
                        </span>
                      )}
                      {i.jaJogou.length > 0 && (
                        <span
                          title="Esteve no elenco nessas temporadas (histórico)"
                          className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"
                        >
                          <Medal size={11} /> Já jogou: {i.jaJogou.join(", ")}
                        </span>
                      )}
                      {i.status !== "pendente" && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            i.status === "aprovada" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                          }`}
                        >
                          {i.status === "aprovada" ? "Aprovada" : "Recusada"}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-gray-500 dark:text-gray-400">
                      {i.email && (
                        <a href={`mailto:${i.email}`} className="inline-flex items-center gap-1 break-all hover:text-unifique-blue">
                          <Mail size={13} /> {i.email}
                        </a>
                      )}
                      {i.fone &&
                        (wa ? (
                          <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-green-600">
                            <MessageCircle size={13} /> {i.fone}
                          </a>
                        ) : (
                          <span>{i.fone}</span>
                        ))}
                      {(i.camisa || i.short) && (
                        <span className="inline-flex items-center gap-1">
                          <Shirt size={13} /> Camisa <strong className="text-gray-700 dark:text-gray-200">{i.camisa ?? "?"}</strong> · Short{" "}
                          <strong className="text-gray-700 dark:text-gray-200">{i.short ?? "?"}</strong>
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="text-xs text-gray-400">{i.quando}</span>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {i.modalidades.map((m) => (
                    <span
                      key={m.id}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        m.id === mod
                          ? "bg-unifique text-white dark:bg-unifique-blue dark:text-gray-950"
                          : "bg-unifique-light text-unifique dark:bg-white/10 dark:text-gray-200"
                      }`}
                    >
                      {m.nome}
                    </span>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 dark:border-white/10">
                  {i.status === "pendente" && (
                    <>
                      <form action={approveEnrollment}>
                        <input type="hidden" name="id" value={i.id} />
                        <button
                          type="submit"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-green-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-green-700"
                        >
                          <Check size={15} /> Aprovar (entra no elenco)
                        </button>
                      </form>
                      <form action={rejectEnrollment}>
                        <input type="hidden" name="id" value={i.id} />
                        <ConfirmButton message={`Recusar a inscrição de ${i.nome}?`} className="btn-claro">
                          <X size={15} /> Recusar
                        </ConfirmButton>
                      </form>
                    </>
                  )}
                  <form action={deleteEnrollment} className="ml-auto">
                    <input type="hidden" name="id" value={i.id} />
                    <ConfirmButton
                      message={`Excluir a inscrição de ${i.nome}? Não dá para desfazer.`}
                      className="btn-perigo"
                    >
                      Excluir
                    </ConfirmButton>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <MostrarMais mostrando={Math.min(limite, filtrados.length)} total={filtrados.length} onMais={() => setLimite((l) => l + 50)} />
    </section>
  );
}
