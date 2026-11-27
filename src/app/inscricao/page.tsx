import Link from "next/link";
import type { Metadata } from "next";
import { CalendarDays, ClipboardList, Lock, Mail, Mars, Share2, ShieldCheck, Trophy, Users, Venus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getTemporadaAtual, isInscricoesAbertas } from "@/lib/settings";
import { createEnrollment } from "@/lib/actions";
import SuccessCelebration from "@/components/SuccessCelebration";
import PhoneInput from "@/components/form/PhoneInput";
import SubmitButton from "@/components/form/SubmitButton";
import Etapas from "@/components/form/Etapas";
import AnimatedCheck from "@/components/anim/AnimatedCheck";
import RememberMe from "@/components/form/RememberMe";
import EmailInput from "@/components/form/EmailInput";
import ScrollIntoView from "@/components/form/ScrollIntoView";
import TamanhosUniforme from "@/components/form/TamanhosUniforme";
import ModalidadesInteresse, { type ModalidadeOpcao } from "@/components/form/ModalidadesInteresse";
import ResumoInscricao from "@/components/form/ResumoInscricao";
import ShareLink from "@/components/ShareLink";
import IconeEsporte from "@/components/IconeEsporte";
import HeroArena from "@/components/anim/HeroArena";
import { bolaDaModalidade, type TipoBola } from "@/components/anim/Bolas";
import { temColunaGenero, temColunasEmail } from "@/lib/schema-check";
import { dominiosAceitos, dominiosTexto } from "@/lib/email";
import { generoDaModalidade, nomeSemCategoria } from "@/lib/categoria";

export const dynamic = "force-dynamic";

// Preview ao divulgar o link (WhatsApp, Teams, e-mail).
export const metadata: Metadata = {
  title: "Inscrição Entre Empresas",
  description:
    "Escolha as modalidades que você quer disputar pela Unifique no Entre Empresas. Leva menos de 1 minuto.",
  openGraph: {
    title: "Inscrição Entre Empresas · Comissão de Esportes Unifique",
    description: "Escolha as modalidades que você quer disputar pela Unifique. Leva menos de 1 minuto.",
  },
};

const MENSAGEM_DIVULGAR = "🏆 Inscrições abertas para o Entre Empresas! Escolha as modalidades que você quer disputar pela Unifique:";

const campo =
  "mt-1 w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base focus:border-unifique focus:outline-none focus:ring-2 focus:ring-unifique/15 dark:border-white/15 dark:bg-gray-800 dark:text-white";
const rotulo = "block text-sm font-semibold text-gray-700 dark:text-gray-200";
const dica = "mt-1 block text-xs text-gray-500 dark:text-gray-400";

const ERROS: Record<string, string> = {
  dados: "Faltou alguma informação. Confira o seu nome e marque pelo menos uma modalidade.",
  categoria: "Escolha a sua categoria: Masculino ou Feminino.",
  tamanho: "Escolha o tamanho da camisa e do short.",
  whatsapp: "O WhatsApp precisa ter DDD, ex: (47) 99999-9999. Se preferir, deixe em branco.",
  fechado: "As inscrições foram encerradas.",
  "ja-inscrito":
    "Já recebemos uma inscrição com este e-mail ou WhatsApp. Se quiser mudar suas modalidades, fale com a comissão.",
  email: `Informe o seu e-mail da Unifique (${dominiosTexto()}).`,
  limite: "Muitas inscrições vieram deste mesmo lugar em pouco tempo. Aguarde alguns minutos e tente de novo.",
};

export default async function InscricaoPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const [aberto, comEmail, comGenero, modalities, inscritos, temporada] = await Promise.all([
    isInscricoesAbertas(),
    temColunasEmail(),
    temColunaGenero(),
    prisma.modality.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true, description: true },
    }),
    prisma.enrollment.count({ where: { status: { in: ["pendente", "aprovada"] } } }),
    getTemporadaAtual(),
  ]);
  const sucesso = params.sucesso === "1";
  const erro = typeof params.erro === "string" ? ERROS[params.erro] : undefined;

  // ---------------- Tela de sucesso ----------------
  if (sucesso) {
    const ids = typeof params.m === "string" ? params.m.split(",").filter(Boolean) : [];
    const escolhidas = modalities.filter((m) => ids.includes(m.id));
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <SuccessCelebration active message="Inscrição enviada! Bora representar a Unifique!" />
        <ScrollIntoView className="entrada-sucesso rounded-3xl bg-white p-6 text-center shadow-sm sm:p-8 dark:bg-gray-900">
          <AnimatedCheck size={76} />
          <h1 className="mt-3 font-display text-2xl font-extrabold text-unifique sm:text-3xl dark:text-white">
            Inscrição recebida!
          </h1>
          <p className="mt-2 text-gray-600 dark:text-gray-300">Valeu por querer representar a Unifique. 💙</p>

          {escolhidas.length > 0 && (
            <div className="mt-5 rounded-2xl bg-unifique-light/60 p-4 text-left dark:bg-white/5">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Você marcou interesse em
              </p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {escolhidas.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-gray-800 shadow-sm dark:bg-gray-900 dark:text-gray-100"
                  >
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-gray-50 dark:bg-white/5">
                      <IconeEsporte nome={m.name} className="h-6 w-6" tamanho={22} />
                    </span>
                    {m.name}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ol className="mx-auto mt-6 max-w-sm space-y-3 text-left text-sm text-gray-600 dark:text-gray-300">
            <li className="flex gap-3">
              <ShieldCheck size={20} className="flex-none text-unifique-blue" />
              A comissão organiza as equipes de cada modalidade com base nas inscrições.
            </li>
            <li className="flex gap-3">
              <Mail size={20} className="flex-none text-unifique-blue" />
              Quando sua equipe for montada, a comissão fala com você pelo e-mail ou WhatsApp informado.
            </li>
            <li className="flex gap-3">
              <CalendarDays size={20} className="flex-none text-unifique-blue" />
              Os jogos e treinos aparecem no calendário do site.
            </li>
          </ol>
        </ScrollIntoView>

        <section className="rounded-3xl bg-gradient-to-br from-unifique to-unifique-blue p-5 text-white shadow-sm">
          <p className="flex items-center gap-2 font-display text-lg font-bold">
            <Share2 size={18} /> Chame a galera do seu setor
          </p>
          <p className="mt-1 text-sm text-white/85">Quanto mais gente, mais modalidades a Unifique consegue montar.</p>
          <div className="manter-claro mt-3 rounded-2xl bg-white p-3">
            <ShareLink path="/inscricao" message={MENSAGEM_DIVULGAR} />
          </div>
        </section>

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/entre-empresas" className="btn-primario">
            <Trophy size={16} /> Ver o Entre Empresas
          </Link>
          <Link href="/calendario" className="btn-claro">
            <CalendarDays size={16} /> Calendário
          </Link>
        </div>
      </div>
    );
  }

  // ---------------- Inscrições encerradas ----------------
  if (!aberto) {
    return (
      <div className="mx-auto max-w-lg">
        <div className="rounded-3xl bg-white p-8 text-center shadow-sm dark:bg-gray-900">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-unifique-light dark:bg-white/10">
            <Lock className="text-unifique dark:text-unifique-blue" size={28} />
          </span>
          <h1 className="mt-4 font-display text-xl font-bold text-unifique dark:text-white">Inscrições encerradas</h1>
          <p className="mt-2 text-gray-600 dark:text-gray-300">
            No momento não há inscrições abertas para o Entre Empresas. Fique de olho nos comunicados: avisamos quando
            abrir a próxima janela.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/comunicados" className="btn-primario">
              Ver comunicados
            </Link>
            <Link href="/entre-empresas" className="btn-claro">
              Modalidades e elencos
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- Formulário ----------------
  const opcoes: ModalidadeOpcao[] = modalities.map((m) => ({
    id: m.id,
    nome: m.name,
    base: nomeSemCategoria(m.name),
    genero: generoDaModalidade(m.name),
    descricao: m.description && m.description.length <= 90 ? m.description : null,
  }));
  const tiposBola = Array.from(
    new Set(modalities.map((m) => bolaDaModalidade(m.name)).filter((b): b is TipoBola => !!b)),
  );
  if (tiposBola.length === 0) tiposBola.push("volei", "futebol", "basquete");
  const nFem = opcoes.filter((o) => o.genero !== "masculino").length;
  const nMasc = opcoes.filter((o) => o.genero !== "feminino").length;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-unifique via-unifique to-unifique-blue p-6 pb-14 text-white shadow-lg sm:p-8 sm:pb-16">
        <div className="anim-aurora pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-unifique-blue/40 blur-3xl" />
        <HeroArena tipos={tiposBola} />
        <div className="relative z-10">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-unifique-yellow">
            <span className="anim-respirar h-2 w-2 rounded-full bg-unifique-green" /> Inscrições abertas
          </p>
          <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            <span className="titulo-reflexo">Entre Empresas {temporada}</span>
          </h1>
          <p className="mt-2 max-w-md text-white/90">
            Escolha as modalidades que você quer disputar pela Unifique. Leva menos de 1 minuto.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/15 px-3 py-1.5 font-semibold backdrop-blur">
              <Trophy size={15} className="text-unifique-yellow" /> {modalities.length} modalidade{modalities.length === 1 ? "" : "s"}
            </span>
            {inscritos >= 3 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/15 px-3 py-1.5 font-semibold backdrop-blur">
                <Users size={15} className="text-unifique-teal" /> {inscritos} colegas já se inscreveram
              </span>
            )}
          </div>
        </div>
      </section>

      {erro && (
        <ScrollIntoView>
          <p className="aviso-entrar aviso-erro">{erro}</p>
        </ScrollIntoView>
      )}

      <form action={createEnrollment} className="rounded-3xl bg-white p-5 shadow-sm sm:p-7 dark:bg-gray-900">
        {/* honeypot anti-spam (invisível) */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

        <Etapas
          titulos={["Seus dados", "Modalidades", "Uniforme"]}
          etapas={[
            <div key="dados" className="space-y-5">
              <label className="block">
                <span className={rotulo}>
                  Nome completo <span className="text-unifique-blue">*</span>
                </span>
                <input
                  name="name"
                  required
                  minLength={3}
                  maxLength={100}
                  autoComplete="name"
                  placeholder="Como está no crachá"
                  className={campo}
                />
              </label>

              {comEmail && (
                <label className="block">
                  <span className={rotulo}>
                    E-mail da Unifique <span className="text-unifique-blue">*</span>
                  </span>
                  <EmailInput dominios={dominiosAceitos()} className={campo} />
                  <span className={dica}>Só colaboradores podem se inscrever. Use o seu e-mail {dominiosTexto()}.</span>
                </label>
              )}

              {comGenero && (
                <fieldset>
                  <legend className={rotulo}>
                    Categoria <span className="text-unifique-blue">*</span>
                  </legend>
                  <div className="mt-1.5 grid grid-cols-2 gap-3">
                    {[
                      { valor: "masculino", rotulo: "Masculino", Icone: Mars, cor: "text-unifique-blue", n: nMasc },
                      { valor: "feminino", rotulo: "Feminino", Icone: Venus, cor: "text-pink-500", n: nFem },
                    ].map((g) => (
                      <label key={g.valor} className="group cursor-pointer">
                        <input type="radio" name="gender" value={g.valor} required className="peer sr-only" />
                        <span className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-gray-200 px-3 py-4 text-center transition duration-200 hover:-translate-y-0.5 hover:border-unifique/40 peer-checked:border-unifique peer-checked:bg-unifique peer-checked:text-white peer-checked:shadow-lg peer-checked:shadow-unifique/20 peer-focus-visible:ring-4 peer-focus-visible:ring-unifique/25 dark:border-white/15 dark:peer-checked:border-unifique-blue dark:peer-checked:bg-unifique-blue">
                          <span className="manter-claro flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm transition duration-300 group-hover:scale-110">
                            <g.Icone size={24} strokeWidth={2.4} className={g.cor} />
                          </span>
                          <span className="font-display text-lg font-bold">{g.rotulo}</span>
                          <span className="text-xs opacity-75">{g.n} modalidade{g.n === 1 ? "" : "s"}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <span className={dica}>
                    Usamos para montar as equipes masculinas e femininas. As modalidades mistas aparecem para todos.
                  </span>
                </fieldset>
              )}

              <label className="block">
                <span className={rotulo}>
                  WhatsApp <span className="font-normal text-gray-500 dark:text-gray-400">(opcional)</span>
                </span>
                <PhoneInput className={campo} required={false} />
                <span className={dica}>Para a comissão te chamar no grupo da modalidade. Nunca aparece no site.</span>
              </label>
            </div>,
            <div key="modalidades" className="space-y-3">
              <div>
                <h2 className="font-display text-lg font-bold text-unifique dark:text-white">
                  Quais modalidades você quer disputar?
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Marque todas que te interessam. É uma inscrição de interesse: a comissão confirma depois.
                </p>
              </div>
              <ModalidadesInteresse modalidades={opcoes} />
            </div>,
            <TamanhosUniforme key="uniforme" />,
          ]}
          final={
            <>
              <ResumoInscricao />
              <RememberMe fields={["name", "email", "phone"]} />
              <SubmitButton className="btn-brilho w-full rounded-2xl bg-unifique py-4 font-display text-lg font-bold text-white shadow-lg shadow-unifique/20 transition hover:bg-unifique-dark">
                <span className="inline-flex items-center gap-2">
                  <ClipboardList size={20} /> Enviar minha inscrição
                </span>
              </SubmitButton>
              <p className="text-center text-xs text-gray-400">
                Ao enviar, você autoriza a comissão a usar estes dados para organizar as equipes do Entre Empresas,
                conforme a{" "}
                <Link href="/privacidade" className="underline hover:text-unifique">
                  Política de Privacidade
                </Link>
                .
              </p>
            </>
          }
        />
      </form>
    </div>
  );
}
