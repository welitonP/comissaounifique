"use client";

import { useEffect, useMemo, useState } from "react";
import MostrarMais from "@/components/admin/MostrarMais";
import {
  Download,
  History,
  LayoutList,
  Mars,
  Search,
  Shirt,
  Users,
  Venus,
  X,
} from "lucide-react";
import { deleteRegistration, definirGeneroAtleta } from "@/lib/actions";
import ConfirmButton from "@/components/ConfirmButton";
import IconeEsporte from "@/components/IconeEsporte";
import type { AtletaItem } from "@/lib/elenco";
import { contarTamanhos } from "@/lib/tamanhos";

function normalizar(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function TagGenero({ g }: { g: string | null }) {
  if (g === "feminino")
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-pink-100 px-2 py-0.5 text-[11px] font-bold text-pink-700 dark:bg-pink-500/15 dark:text-pink-300">
        <Venus size={11} /> Feminino
      </span>
    );
  if (g === "masculino")
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
        <Mars size={11} /> Masculino
      </span>
    );
  return null;
}

type Pessoa = {
  chave: string;
  nome: string;
  genero: string | null;
  info: string;
  contato: string;
  camisa: string | null;
  short: string | null;
  temporadas: (number | "atual")[];
  linhas: AtletaItem[];
};

// Elenco do Entre Empresas com filtros por temporada, modalidade e sexo, em
// duas visões: por pessoa (com as modalidades dela) ou por modalidade (para
// montar as equipes). O Excel sai com os mesmos filtros da tela.
export default function AtletasLista({
  itens,
  temporadas,
  temporadaAtual,
  comGenero,
}: {
  itens: AtletaItem[];
  temporadas: number[];
  temporadaAtual: number;
  comGenero: boolean;
}) {
  const [temp, setTemp] = useState<string>("atual");
  const [busca, setBusca] = useState("");
  const [mod, setMod] = useState("");
  const [sexo, setSexo] = useState("");
  const [visao, setVisao] = useState<"pessoa" | "modalidade">("pessoa");
  const [limite, setLimite] = useState(60);
  useEffect(() => setLimite(60), [temp, busca, mod, sexo]);

  const daTemporada = useMemo(
    () => itens.filter((i) => temp === "todas" || String(i.temporada) === temp),
    [itens, temp],
  );
  const modalidades = useMemo(
    () => [...new Set(daTemporada.map((i) => i.modalidade))],
    [daTemporada],
  );
  const modAtiva = modalidades.includes(mod) ? mod : "";

  const filtrados = useMemo(() => {
    const q = normalizar(busca);
    return daTemporada.filter(
      (i) =>
        (!modAtiva || i.modalidade === modAtiva) &&
        (!sexo || (sexo === "sem" ? i.genero === null : i.genero === sexo)) &&
        (!q || normalizar(i.nome).includes(q)),
    );
  }, [daTemporada, busca, modAtiva, sexo]);

  const pessoas = useMemo(() => {
    const mapa = new Map<string, Pessoa>();
    for (const i of filtrados) {
      const chave = normalizar(i.nome);
      const p = mapa.get(chave) ?? {
        chave,
        nome: i.nome,
        genero: null,
        info: "",
        contato: "",
        camisa: null,
        short: null,
        temporadas: [],
        linhas: [],
      };
      p.genero ??= i.genero;
      p.info ||= i.info;
      p.contato ||= i.contato;
      p.camisa ??= i.camisa;
      p.short ??= i.short;
      if (!p.temporadas.includes(i.temporada)) p.temporadas.push(i.temporada);
      p.linhas.push(i);
      mapa.set(chave, p);
    }
    return [...mapa.values()].sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR"),
    );
  }, [filtrados]);

  const porModalidade = useMemo(() => {
    const mapa = new Map<string, AtletaItem[]>();
    for (const i of filtrados)
      mapa.set(i.modalidade, [...(mapa.get(i.modalidade) ?? []), i]);
    return [...mapa.entries()];
  }, [filtrados]);

  const nMasc = pessoas.filter((p) => p.genero === "masculino").length;
  const nFem = pessoas.filter((p) => p.genero === "feminino").length;
  const nSem = pessoas.length - nMasc - nFem;
  // Pedido de uniformes do que está filtrado (uma peça por pessoa).
  const camisas = contarTamanhos(pessoas.map((p) => p.camisa));
  const shorts = contarTamanhos(pessoas.map((p) => p.short));
  const semTamanho = pessoas.filter((p) => !p.camisa || !p.short).length;

  const excel = `/api/export/elenco?${new URLSearchParams({
    temporada: temp,
    ...(modAtiva ? { modalidade: modAtiva } : {}),
    ...(sexo ? { genero: sexo } : {}),
    ...(busca.trim() ? { q: busca.trim() } : {}),
  })}`;
  const rotuloTemp = (t: number | "atual") =>
    t === "atual" ? `${temporadaAtual}` : `${t}`;
  const editavel = temp === "atual";
  const temFiltro = Boolean(busca || modAtiva || sexo);

  const chip = (ativo: boolean) =>
    `inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
      ativo
        ? "bg-unifique text-white shadow-sm dark:bg-unifique-blue dark:text-gray-950"
        : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-300 dark:ring-white/10"
    }`;

  return (
    <section id="atletas" className="space-y-3">
      {/* Temporada */}
      <div className="flex flex-wrap items-center gap-2" aria-label="Temporada">
        <button
          type="button"
          onClick={() => setTemp("atual")}
          className={chip(temp === "atual")}
        >
          Elenco {temporadaAtual}
          <span
            className={`rounded-full px-1.5 text-xs ${temp === "atual" ? "bg-white/20" : "bg-gray-100 dark:bg-white/10"}`}
          >
            {itens.filter((i) => i.temporada === "atual").length}
          </span>
        </button>
        {temporadas.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTemp(String(t))}
            className={chip(temp === String(t))}
          >
            <History size={14} /> {t}
          </button>
        ))}
        {temporadas.length > 0 && (
          <button
            type="button"
            onClick={() => setTemp("todas")}
            className={chip(temp === "todas")}
          >
            Todas
          </button>
        )}
      </div>

      {!editavel && (
        <p className="aviso-info text-sm">
          Histórico{" "}
          {temp === "todas" ? "de todas as temporadas" : `da temporada ${temp}`}
          : só para consulta. Quem conta para as equipes é o elenco{" "}
          {temporadaAtual}.
        </p>
      )}

      {/* Filtros */}
      <div className="cartao grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative block">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar atleta pelo nome"
            placeholder="Buscar atleta pelo nome"
            className="campo pl-9"
          />
        </label>
        <select
          value={modAtiva}
          onChange={(e) => setMod(e.target.value)}
          aria-label="Filtrar por modalidade"
          className="campo"
        >
          <option value="">Todas as modalidades</option>
          {modalidades.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={sexo}
          onChange={(e) => setSexo(e.target.value)}
          aria-label="Filtrar por sexo"
          className="campo"
        >
          <option value="">Masculino e Feminino</option>
          <option value="masculino">Só Masculino</option>
          <option value="feminino">Só Feminino</option>
          <option value="sem">Sem sexo informado</option>
        </select>
      </div>

      {/* Resumo + ações */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
          <span className="inline-flex items-center gap-1 font-semibold">
            <Users size={15} /> {pessoas.length} atleta
            {pessoas.length === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300">
            <Mars size={14} /> {nMasc}
          </span>
          <span className="inline-flex items-center gap-1 text-pink-700 dark:text-pink-300">
            <Venus size={14} /> {nFem}
          </span>
          {nSem > 0 && <span className="text-gray-400">{nSem} sem sexo</span>}
          {temFiltro && (
            <button
              type="button"
              onClick={() => {
                setBusca("");
                setMod("");
                setSexo("");
              }}
              className="font-semibold text-unifique-blue hover:underline"
            >
              limpar filtros
            </button>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <div
            className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-white/10"
            role="group"
            aria-label="Visão"
          >
            {(
              [
                ["pessoa", "Por pessoa", Users],
                ["modalidade", "Por modalidade", LayoutList],
              ] as const
            ).map(([v, r, Icone]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVisao(v)}
                aria-pressed={visao === v}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition ${
                  visao === v
                    ? "bg-white text-unifique shadow-sm dark:bg-gray-800 dark:text-white"
                    : "text-gray-500 hover:text-gray-800 dark:text-gray-400"
                }`}
              >
                <Icone size={14} /> {r}
              </button>
            ))}
          </div>
          <a
            href={excel}
            className="btn-primario inline-flex items-center gap-2"
          >
            <Download size={16} /> Baixar Excel
          </a>
        </div>
      </div>

      {(camisas.length > 0 || shorts.length > 0) && (
        <div className="cartao flex flex-wrap items-start gap-x-6 gap-y-2 text-sm" data-uniformes>
          <p className="flex items-center gap-1.5 font-semibold text-gray-700 dark:text-gray-200">
            <Shirt size={16} className="text-unifique-blue" /> Uniformes
            {modAtiva ? ` · ${modAtiva}` : ""}
          </p>
          {(
            [
              ["Camisa", camisas],
              ["Short", shorts],
            ] as const
          ).map(([rot, lista]) => (
            <p key={rot} className="flex flex-wrap items-center gap-1.5">
              <span className="text-gray-500 dark:text-gray-400">{rot}:</span>
              {lista.map((t) => (
                <span
                  key={t.tamanho}
                  className="rounded-lg bg-gray-100 px-2 py-0.5 font-semibold tabular-nums text-gray-800 dark:bg-white/10 dark:text-gray-100"
                >
                  {t.tamanho} <span className="text-unifique-blue">{t.n}</span>
                </span>
              ))}
            </p>
          ))}
          {semTamanho > 0 && (
            <p className="text-xs text-gray-400">
              {semTamanho} sem tamanho informado
            </p>
          )}
        </div>
      )}

      {filtrados.length === 0 ? (
        <p className="vazio">
          {daTemporada.length === 0
            ? editavel
              ? `O elenco ${temporadaAtual} ainda está vazio. Aprove inscrições em Gerenciar → Inscrições ou adicione atletas nas modalidades abaixo.`
              : "Nenhum atleta nesta temporada."
            : "Nenhum atleta com esses filtros."}
        </p>
      ) : visao === "pessoa" ? (
        <ul className="grid gap-2 lg:grid-cols-2" data-visao="pessoa">
          {pessoas.slice(0, limite).map((p) => (
            <li key={p.chave} data-atleta className="cartao">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-display font-bold text-gray-900 dark:text-white">
                    {p.nome} <TagGenero g={p.genero} />
                    {!editavel &&
                      p.temporadas.map((t) => (
                        <span
                          key={String(t)}
                          className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-600 dark:bg-white/10 dark:text-gray-300"
                        >
                          {rotuloTemp(t)}
                        </span>
                      ))}
                  </p>
                  {(p.info || p.contato) && (
                    <p className="mt-0.5 break-words text-xs text-gray-500 dark:text-gray-400">
                      {[p.info, p.contato].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {(p.camisa || p.short) && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                      <Shirt size={12} /> Camisa <strong className="text-gray-700 dark:text-gray-200">{p.camisa ?? "?"}</strong>{" "}
                      · Short <strong className="text-gray-700 dark:text-gray-200">{p.short ?? "?"}</strong>
                    </p>
                  )}
                </div>
                {editavel && comGenero && !p.genero && (
                  <form
                    action={definirGeneroAtleta}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="hidden"
                      name="ids"
                      value={p.linhas.map((l) => l.id).join(",")}
                    />
                    <span className="text-[11px] text-gray-400">Sexo:</span>
                    <button
                      name="gender"
                      value="masculino"
                      title="Marcar como masculino"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-sky-600 ring-1 ring-sky-200 hover:bg-sky-50 dark:ring-sky-500/30 dark:hover:bg-sky-500/10"
                    >
                      <Mars size={15} />
                      <span className="sr-only">Masculino</span>
                    </button>
                    <button
                      name="gender"
                      value="feminino"
                      title="Marcar como feminino"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-pink-600 ring-1 ring-pink-200 hover:bg-pink-50 dark:ring-pink-500/30 dark:hover:bg-pink-500/10"
                    >
                      <Venus size={15} />
                      <span className="sr-only">Feminino</span>
                    </button>
                  </form>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {p.linhas.map((l) => (
                  <span
                    key={l.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-unifique-light py-0.5 pl-1.5 pr-1 text-xs font-semibold text-unifique dark:bg-white/10 dark:text-gray-100"
                  >
                    <IconeEsporte
                      nome={l.modalidade}
                      className="h-4 w-4"
                      tamanho={14}
                    />
                    {l.modalidade}
                    {temp === "todas" && (
                      <span className="font-normal opacity-70">
                        {rotuloTemp(l.temporada)}
                      </span>
                    )}
                    {editavel ? (
                      <form action={deleteRegistration} className="inline-flex">
                        <input type="hidden" name="id" value={l.id} />
                        <ConfirmButton
                          message={`Tirar ${p.nome} do elenco de ${l.modalidade}?`}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full text-gray-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-500/20"
                        >
                          <X size={12} />
                          <span className="sr-only">
                            Tirar de {l.modalidade}
                          </span>
                        </ConfirmButton>
                      </form>
                    ) : (
                      <span className="w-1" />
                    )}
                  </span>
                ))}
              </div>
            </li>
          ))}
          <li className="lg:col-span-2">
            <MostrarMais
              mostrando={Math.min(limite, pessoas.length)}
              total={pessoas.length}
              passo={60}
              onMais={() => setLimite((l) => l + 60)}
            />
          </li>
        </ul>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2" data-visao="modalidade">
          {porModalidade.map(([nome, lista]) => {
            const m = lista.filter((l) => l.genero === "masculino").length;
            const f = lista.filter((l) => l.genero === "feminino").length;
            return (
              <section key={nome} className="cartao">
                <h3 className="flex items-center gap-2 font-display font-bold text-unifique dark:text-white">
                  <IconeEsporte nome={nome} className="h-6 w-6" tamanho={20} />
                  <span className="min-w-0 flex-1 truncate">{nome}</span>
                  <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">
                    {lista.length}
                  </span>
                </h3>
                <p className="mt-0.5 text-xs text-gray-400">
                  {m} masculino · {f} feminino
                  {lista.length - m - f > 0
                    ? ` · ${lista.length - m - f} sem sexo`
                    : ""}
                </p>
                <ol className="mt-2 space-y-1 text-sm">
                  {lista.map((l, k) => (
                    <li
                      key={l.id}
                      className="flex items-center gap-2 rounded-lg bg-gray-50 px-2.5 py-1.5 dark:bg-white/5"
                    >
                      <span className="w-5 text-right text-xs tabular-nums text-gray-400">
                        {k + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-gray-800 dark:text-gray-100">
                        {l.nome}
                      </span>
                      {temp === "todas" && (
                        <span className="text-[11px] text-gray-400">
                          {rotuloTemp(l.temporada)}
                        </span>
                      )}
                      {(l.camisa || l.short) && (
                        <span className="text-[11px] tabular-nums text-gray-500 dark:text-gray-400" title="Camisa / Short">
                          {l.camisa ?? "?"}/{l.short ?? "?"}
                        </span>
                      )}
                      <TagGenero g={l.genero} />
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
