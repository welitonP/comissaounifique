import { Archive, CalendarRange, Plus } from "lucide-react";
import { requireUserPage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  arquivarElenco,
  createModality,
  createRegistration,
  deleteModality,
  salvarTemporada,
} from "@/lib/actions";
import { carregarElenco } from "@/lib/elenco";
import { getTemporadaAtual } from "@/lib/settings";
import AdminTopo from "@/components/admin/AdminTopo";
import AtletasLista from "@/components/admin/AtletasLista";
import BotaoApagar from "@/components/admin/BotaoApagar";
import Campo from "@/components/admin/Campo";
import ConfirmButton from "@/components/ConfirmButton";
import IconeEsporte from "@/components/IconeEsporte";
import { TAMANHOS } from "@/lib/tamanhos";

export const dynamic = "force-dynamic";

export default async function AdminEntreEmpresasPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireUserPage();
  const [params, modalities, elenco, temporadaAtual] = await Promise.all([
    searchParams,
    prisma.modality.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
      include: { _count: { select: { registrations: true } } },
    }),
    carregarElenco(),
    getTemporadaAtual(),
  ]);
  const ativos = elenco.itens.filter((i) => i.temporada === "atual").length;
  // Primeira vez (histórico vazio): o elenco que já existe é da temporada
  // passada. Depois disso, encerrar = guardar a temporada atual.
  const primeiraVez = elenco.temporadas.length === 0;
  const anoSugerido = primeiraVez ? temporadaAtual - 1 : temporadaAtual;
  const jaTemAno = elenco.temporadas.includes(anoSugerido);

  const arquivou = typeof params.arquivou === "string" ? params.arquivou : "";
  const erro = typeof params.erro === "string" ? params.erro : "";

  return (
    <div className="space-y-8">
      <AdminTopo
        titulo="Entre Empresas"
        descricao={`Elenco ${temporadaAtual}, histórico das temporadas passadas e modalidades.`}
      />

      {arquivou && (
        <p className="aviso-entrar aviso-ok">
          Pronto: {params.n ?? 0} registro(s) foram para o histórico da
          temporada {arquivou}. O elenco {temporadaAtual} começa do zero com as
          novas aprovações.
        </p>
      )}
      {params.temporada === "salva" && (
        <p className="aviso-entrar aviso-ok">
          Temporada atual salva: {temporadaAtual}.
        </p>
      )}
      {erro === "ano" && (
        <p className="aviso-entrar aviso-erro">
          Informe um ano válido (ex: {temporadaAtual}).
        </p>
      )}
      {erro === "sql" && (
        <p className="aviso-entrar aviso-erro">
          O histórico ainda não existe no banco. Rode o arquivo
          scripts/inscricao-categoria.sql e tente de novo.
        </p>
      )}
      {(!elenco.comGenero || !elenco.comHistorico) && (
        <p className="aviso-info text-sm">
          Falta rodar o SQL <strong>scripts/inscricao-categoria.sql</strong> no
          banco para gravar o sexo de cada atleta e guardar o histórico das
          temporadas. Enquanto isso, o sexo é deduzido pelo nome da modalidade.
        </p>
      )}

      {ativos > 0 && primeiraVez && !arquivou && (
        <p className="aviso-info text-sm">
          O histórico ainda está vazio. Se quem está no elenco hoje jogou a
          temporada {anoSugerido}, guarde no histórico antes de aprovar as
          inscrições de {temporadaAtual}, para não misturar.{" "}
          <a href="#temporada" className="font-semibold underline">
            Encerrar temporada {anoSugerido}
          </a>
        </p>
      )}

      {/* Elenco + histórico */}
      <AtletasLista
        itens={elenco.itens}
        temporadas={elenco.temporadas}
        temporadaAtual={temporadaAtual}
        comGenero={elenco.comGenero}
      />

      {/* Modalidades */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-xl font-bold text-unifique dark:text-white">
            Modalidades
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Escreva Masculino, Feminino ou Misto no nome (ex: Futsal Feminino):
            a inscrição usa isso para mostrar cada modalidade para a categoria
            certa.
          </p>
        </div>

        <details className="cartao group">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-unifique dark:text-white">
            <Plus size={18} className="transition group-open:rotate-45" /> Nova
            modalidade
          </summary>
          <form action={createModality} className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-3">
              <Campo rotulo="Nome" className="flex-1">
                <input
                  name="name"
                  placeholder="Ex: Futsal Feminino"
                  required
                  className="campo"
                />
              </Campo>
              <Campo rotulo="Ordem" className="w-24">
                <input
                  name="order"
                  type="number"
                  defaultValue={0}
                  className="campo"
                />
              </Campo>
            </div>
            <Campo rotulo="Descrição curta" opcional>
              <input name="description" className="campo" />
            </Campo>
            <Campo rotulo="Informações / regras" opcional>
              <textarea name="info" rows={2} className="campo" />
            </Campo>
            <button type="submit" className="btn-primario">
              Criar modalidade
            </button>
          </form>
        </details>

        <div className="grid gap-3 lg:grid-cols-2">
          {modalities.map((modality) => (
            <section key={modality.id} className="cartao">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-gray-50 dark:bg-white/5">
                    <IconeEsporte
                      nome={modality.name}
                      className="h-6 w-6"
                      tamanho={22}
                    />
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate font-display font-bold text-unifique dark:text-white">
                      {modality.name}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {modality._count.registrations} no elenco {temporadaAtual}
                      {modality.description ? ` · ${modality.description}` : ""}
                    </p>
                  </div>
                </div>
                <form action={deleteModality}>
                  <input type="hidden" name="id" value={modality.id} />
                  <BotaoApagar mensagem="Remover esta modalidade? O elenco atual dela também sai (o histórico das temporadas passadas fica guardado). Não dá para desfazer.">
                    Remover
                  </BotaoApagar>
                </form>
              </div>

              <details className="group/add mt-3 border-t border-gray-100 pt-2 dark:border-white/10">
                <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-unifique-blue">
                  <Plus
                    size={16}
                    className="transition group-open/add:rotate-45"
                  />{" "}
                  Adicionar atleta à mão
                </summary>
                <form
                  action={createRegistration}
                  className="mt-2 grid gap-2 sm:grid-cols-2"
                >
                  <input type="hidden" name="modalityId" value={modality.id} />
                  <input
                    aria-label="Nome do atleta"
                    name="companyName"
                    placeholder="Nome do atleta"
                    required
                    className="campo-mini sm:col-span-2"
                  />
                  <select
                    aria-label="Sexo"
                    name="gender"
                    defaultValue=""
                    className="campo-mini"
                  >
                    <option value="">Sexo</option>
                    <option value="masculino">Masculino</option>
                    <option value="feminino">Feminino</option>
                  </select>
                  <select aria-label="Camisa" name="shirtSize" defaultValue="" className="campo-mini">
                    <option value="">Camisa</option>
                    {TAMANHOS.map((t) => (
                      <option key={t} value={t}>
                        Camisa {t}
                      </option>
                    ))}
                  </select>
                  <select aria-label="Short" name="shortsSize" defaultValue="" className="campo-mini">
                    <option value="">Short</option>
                    {TAMANHOS.map((t) => (
                      <option key={t} value={t}>
                        Short {t}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Posição/Função"
                    name="responsible"
                    placeholder="Posição/Função"
                    className="campo-mini"
                  />
                  <input
                    aria-label="Contato"
                    name="contact"
                    placeholder="Contato"
                    className="campo-mini"
                  />
                  <button type="submit" className="btn-azul">
                    Adicionar atleta
                  </button>
                </form>
              </details>
            </section>
          ))}
        </div>
        {modalities.length === 0 && (
          <p className="vazio">Nenhuma modalidade criada.</p>
        )}
      </section>

      {/* Temporada */}
      <section id="temporada" className="grid gap-3 lg:grid-cols-2">
        <div className="cartao">
          <h2 className="cartao-titulo flex items-center gap-2">
            <CalendarRange size={18} /> Temporada atual
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Ano do Entre Empresas que está sendo montado com as inscrições.
            Aparece na página de inscrição e no Excel.
          </p>
          <form
            action={salvarTemporada}
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <Campo rotulo="Ano" className="w-28">
              <input
                name="ano"
                type="number"
                min={2015}
                max={2100}
                defaultValue={temporadaAtual}
                required
                className="campo"
              />
            </Campo>
            <button type="submit" className="btn-azul">
              Salvar
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <h2 className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-200">
            <Archive size={18} /> Encerrar temporada
          </h2>
          <p className="mt-1 text-sm text-amber-700 dark:text-amber-200/80">
            Manda o elenco atual ({ativos} registro{ativos === 1 ? "" : "s"})
            para o histórico com o ano escolhido. Nada é apagado: o histórico
            fica aqui em cima para consulta e o elenco {temporadaAtual} começa
            do zero.
          </p>
          <form
            action={arquivarElenco}
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <Campo rotulo="Guardar como temporada" className="w-44">
              <input
                name="ano"
                type="number"
                min={2015}
                max={2100}
                defaultValue={anoSugerido}
                required
                className="campo"
              />
            </Campo>
            <ConfirmButton
              message={`Mandar os ${ativos} registros do elenco atual para o histórico?${
                jaTemAno
                  ? " Esse ano já tem histórico: os atletas serão somados a ele."
                  : ""
              }`}
              className="manter-claro rounded-xl border border-amber-400 bg-white px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-100"
            >
              Guardar no histórico
            </ConfirmButton>
          </form>
        </div>
      </section>
    </div>
  );
}
