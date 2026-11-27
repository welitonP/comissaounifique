import { Download, Link2, Mars, Venus } from "lucide-react";
import { requireUserPage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isInscricoesAbertas } from "@/lib/settings";
import { clearEnrollments, toggleInscricoes } from "@/lib/actions";
import { normalizarNome, temporadasPorPessoa } from "@/lib/elenco";
import { getTemporadaAtual } from "@/lib/settings";
import Link from "next/link";
import { temColunaGenero, temColunasEmail, temColunasTamanho } from "@/lib/schema-check";
import { tamanhosDaInscricao } from "@/lib/tamanhos";
import { fmtDataHora } from "@/lib/datas";
import ConfirmButton from "@/components/ConfirmButton";
import AdminTopo from "@/components/admin/AdminTopo";
import ShareLink from "@/components/ShareLink";
import IconeEsporte from "@/components/IconeEsporte";
import InscricoesLista, { type InscricaoItem } from "@/components/admin/InscricoesLista";

export const dynamic = "force-dynamic";

const MENSAGEM_DIVULGAR = "🏆 Inscrições abertas para o Entre Empresas! Escolha as modalidades que você quer disputar pela Unifique:";

export default async function AdminInscricoesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireUserPage();
  const [comEmail, comGenero, comTamanho] = await Promise.all([
    temColunasEmail(),
    temColunaGenero(),
    temColunasTamanho(),
  ]);
  const [params, aberto, lidas, modalities, veteranos, temporadaAtual] = await Promise.all([
    searchParams,
    isInscricoesAbertas(),
    prisma.enrollment.findMany({
      orderBy: { createdAt: "desc" },
      omit: { email: !comEmail, gender: !comGenero, shortsSize: !comTamanho },
    }),
    prisma.modality.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    temporadasPorPessoa(),
    getTemporadaAtual(),
  ]);
  const enrollments = lidas as (typeof lidas[number] & { email?: string | null; gender?: string | null; shortsSize?: string | null })[];
  const nomePorId = new Map(modalities.map((m) => [m.id, m.name]));

  const itens: InscricaoItem[] = enrollments.map((e) => ({
    id: e.id,
    nome: e.name,
    email: e.email ?? null,
    fone: e.phone || e.contact || null,
    genero: e.gender ?? null,
    ...tamanhosDaInscricao(e.shirtSize, e.shortsSize),
    // nome atual da modalidade; se ela foi apagada, fica o nome guardado na inscrição
    modalidades: e.modalityIds
      .split(",")
      .filter(Boolean)
      .map((id, k) => ({ id, nome: nomePorId.get(id) ?? e.modalityNames.split(", ")[k] ?? "Modalidade removida" })),
    status: e.status,
    quando: fmtDataHora(e.createdAt),
    jaJogou: veteranos.get(normalizarNome(e.name)) ?? [],
  }));

  // Painel: quantos interessados por modalidade (sem contar as recusadas)
  const validas = itens.filter((i) => i.status !== "recusada");
  const masc = validas.filter((i) => i.genero === "masculino").length;
  const fem = validas.filter((i) => i.genero === "feminino").length;
  const porModalidade = modalities
    .map((m) => {
      const q = validas.filter((i) => i.modalidades.some((x) => x.id === m.id));
      return {
        ...m,
        total: q.length,
        m: q.filter((i) => i.genero === "masculino").length,
        f: q.filter((i) => i.genero === "feminino").length,
      };
    })
    .sort((a, b) => b.total - a.total);
  const maior = Math.max(1, ...porModalidade.map((p) => p.total));
  const temSemCategoria = porModalidade.some((p) => p.total > p.m + p.f);
  const modInicial = typeof params.mod === "string" ? params.mod : "";

  return (
    <div className="space-y-6">
      <AdminTopo
        titulo={`Inscrições Entre Empresas ${temporadaAtual}`}
        descricao="Quem quer disputar cada modalidade. Aprove para colocar a pessoa no elenco."
      >
        <a href="/api/export/inscricoes" className="btn-primario">
          <Download size={16} /> Baixar Excel
        </a>
      </AdminTopo>

      {params.limpou === "inscricoes" && <p className="aviso-ok">Fila de inscrições limpa. Pronto para a nova temporada.</p>}
      {params.limpou === "elenco" && (
        <p className="aviso-ok">Elenco atual limpo. Os novos aprovados montam o elenco do próximo ano.</p>
      )}
      {!comGenero && (
        <p className="aviso-info">
          Falta rodar o SQL da categoria (scripts/inscricao-categoria.sql) no Supabase. Até lá, a inscrição não pergunta
          Masculino ou Feminino.
        </p>
      )}

      {/* Abrir/fechar + link para divulgar */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="cartao flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="cartao-titulo flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${aberto ? "anim-respirar bg-green-500" : "bg-red-500"}`} />
              {aberto ? "Inscrições abertas" : "Inscrições encerradas"}
            </p>
            <p className="text-sm text-gray-500">
              {aberto ? "Qualquer colaborador consegue se inscrever pelo link." : "A página mostra “encerradas” para quem abrir o link."}
            </p>
          </div>
          <form action={toggleInscricoes}>
            <input type="hidden" name="abrir" value={aberto ? "0" : "1"} />
            {aberto ? (
              <ConfirmButton
                message="Encerrar as inscrições? Quem abrir o link verá que estão encerradas."
                className="inline-flex min-h-[42px] items-center rounded-xl bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600"
              >
                Encerrar inscrições
              </ConfirmButton>
            ) : (
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
              >
                Abrir inscrições
              </button>
            )}
          </form>
        </div>
        <div className="cartao">
          <p className="cartao-titulo flex items-center gap-2">
            <Link2 size={17} /> Link para divulgar
          </p>
          <p className="mb-2 text-sm text-gray-500">Mande no WhatsApp, no Teams ou no e-mail da empresa.</p>
          <ShareLink path="/inscricao" message={MENSAGEM_DIVULGAR} />
        </div>
      </div>

      {/* Números */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-gradient-to-br from-unifique to-unifique-blue p-4 text-white shadow-sm">
          <p className="font-display text-3xl font-extrabold leading-none">{validas.length}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-white/80">Inscritos</p>
        </div>
        <div className="cartao">
          <p className="flex items-center gap-1.5 font-display text-3xl font-extrabold leading-none text-sky-600 dark:text-sky-400">
            <Mars size={22} /> {masc}
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Masculino</p>
        </div>
        <div className="cartao">
          <p className="flex items-center gap-1.5 font-display text-3xl font-extrabold leading-none text-pink-600 dark:text-pink-400">
            <Venus size={22} /> {fem}
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Feminino</p>
        </div>
      </div>

      {/* Interessados por modalidade */}
      <section className="cartao">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="cartao-titulo">Interessados por modalidade</h2>
          <p className="flex items-center gap-3 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Masculino
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-pink-500" /> Feminino
            </span>
            {temSemCategoria && (
              <span className="inline-flex items-center gap-1" title="Inscrições feitas antes de existir a pergunta de categoria">
                <span className="h-2.5 w-2.5 rounded-sm bg-gray-300 dark:bg-gray-600" /> Sem categoria
              </span>
            )}
          </p>
        </div>
        {porModalidade.length === 0 ? (
          <p className="vazio">Nenhuma modalidade cadastrada. Cadastre em Gerenciar → Entre Empresas.</p>
        ) : (
          <ul className="space-y-1">
            {porModalidade.map((p, i) => (
              <li key={p.id}>
                <a
                  href={`/admin/inscricoes?mod=${p.id}#lista`}
                  className="group grid grid-cols-[2.25rem_1fr_auto] items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-gray-50 dark:hover:bg-white/5"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-50 transition group-hover:rotate-[-8deg] dark:bg-white/5">
                    <IconeEsporte nome={p.name} className="h-6 w-6" tamanho={22} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-gray-800 dark:text-gray-100">{p.name}</span>
                    <span className="mt-1 block h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                      {p.total > 0 && (
                        <span
                          className="barra-enquete flex h-full overflow-hidden rounded-full"
                          style={{ width: `${(p.total / maior) * 100}%`, animationDelay: `${i * 50}ms` }}
                        >
                          <span className="h-full bg-sky-500" style={{ width: `${(p.m / p.total) * 100}%` }} />
                          <span className="h-full bg-pink-500" style={{ width: `${(p.f / p.total) * 100}%` }} />
                          <span className="h-full flex-1 bg-gray-300 dark:bg-gray-600" />
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-lg font-bold leading-none text-unifique dark:text-white">{p.total}</span>
                    {p.total > 0 && (
                      <span className="whitespace-nowrap text-[11px] text-gray-400">
                        {p.m} M · {p.f} F{p.total - p.m - p.f > 0 ? ` · ${p.total - p.m - p.f} s/ cat.` : ""}
                      </span>
                    )}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Lista */}
      <div id="lista" className="scroll-mt-24">
        <h2 className="cartao-titulo mb-2">Inscrições</h2>
        {itens.length === 0 ? (
          <p className="vazio">Ninguém se inscreveu ainda. Divulgue o link acima!</p>
        ) : (
          <InscricoesLista
            itens={itens}
            modalidades={modalities.map((m) => ({ id: m.id, nome: m.name }))}
            modalidadeInicial={modInicial}
            comGenero={comGenero}
          />
        )}
      </div>

      {/* Nova temporada */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
        <h2 className="font-semibold text-amber-800 dark:text-amber-200">Nova temporada</h2>
        <p className="mt-1 text-sm text-amber-700 dark:text-amber-200/80">
          O elenco de cada ano não se perde: em{" "}
          <Link href="/admin/entre-empresas#temporada" className="font-semibold underline">
            Gerenciar → Entre Empresas
          </Link>{" "}
          ele vai para o histórico e o novo começa do zero. Aqui dá para limpar só a fila de inscrições (baixe o Excel
          antes: esta limpeza não pode ser desfeita).
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <form action={clearEnrollments}>
            <ConfirmButton
              message="Limpar TODA a fila de inscrições (pendentes e histórico)? Esta ação não pode ser desfeita."
              className="manter-claro rounded-lg border border-amber-400 bg-white px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
            >
              Limpar fila de inscrições ({enrollments.length})
            </ConfirmButton>
          </form>
        </div>
      </section>
    </div>
  );
}
