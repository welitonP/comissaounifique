import { Download } from "lucide-react";
import { requireUserPage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTemporadaAtual } from "@/lib/settings";
import { temTabelaHistorico } from "@/lib/schema-check";
import AdminTopo from "@/components/admin/AdminTopo";

export const dynamic = "force-dynamic";

export default async function AdminExportarPage() {
  await requireUserPage();
  const modalities = await prisma.modality.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    include: { _count: { select: { registrations: true } } },
  });
  const total = modalities.reduce((s, m) => s + m._count.registrations, 0);
  const [temporadaAtual, temporadas] = await Promise.all([
    getTemporadaAtual(),
    temTabelaHistorico().then((ok) =>
      ok ? prisma.athleteHistory.groupBy({ by: ["season"], orderBy: { season: "desc" } }).then((r) => r.map((x) => x.season)) : [],
    ),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <AdminTopo titulo="Exportar dados" />
        <p className="text-sm text-gray-500">
          Baixe a lista de atletas do elenco em planilha (CSV, abre no Excel). Filtre por modalidade,
          sexo e temporada, ou exporte tudo.
        </p>
      </div>

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="cartao-titulo">Elenco por modalidade</h2>
        <form method="get" action="/api/export/elenco" className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label className="block">
              <span className="rotulo">Modalidade</span>
              <select
                name="modality"
                defaultValue="all"
                className="campo"
              >
                <option value="all">Todas as modalidades ({total})</option>
                {modalities.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m._count.registrations})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="rotulo">Sexo</span>
            <select name="genero" defaultValue="" className="campo">
              <option value="">Masculino e Feminino</option>
              <option value="masculino">Só Masculino</option>
              <option value="feminino">Só Feminino</option>
            </select>
          </label>
          <label className="block">
            <span className="rotulo">Temporada</span>
            <select name="temporada" defaultValue="atual" className="campo">
              <option value="atual">Elenco {temporadaAtual} (atual)</option>
              {temporadas.map((t) => (
                <option key={t} value={t}>
                  Histórico {t}
                </option>
              ))}
              {temporadas.length > 0 && <option value="todas">Todas as temporadas</option>}
            </select>
          </label>
          <button
            type="submit"
            className="btn-primario inline-flex items-center gap-2"
          >
            <Download size={18} /> Baixar Excel
          </button>
        </form>
        <p className="mt-3 text-xs text-gray-400">
          O arquivo traz nome, sexo, modalidade, posição e contato dos atletas. Trate esses
          dados conforme a Política de Privacidade (LGPD).
        </p>
      </section>
    </div>
  );
}
