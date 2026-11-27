"use server";

import { cookies } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import {
  hashPassword,
  requireMaster,
  requireUser,
  verifyPassword,
} from "./auth";
import { SESSION_COOKIE, createSessionToken } from "./session";
import { notifyWebhook } from "./webhook";
import {
  temColunasArquivoRegulamento,
  temColunasEmail,
  temColunaGenero,
  temColunaGeneroElenco,
  temColunasTamanho,
  temTabelaHistorico,
} from "./schema-check";
import { lerTamanho, tamanhosDaInscricao, textoTamanhos } from "./tamanhos";
import { getTemporadaAtual, lerTemporada, setTemporadaAtual } from "./settings";
import { generoDoAtleta, lerGenero, modalidadeServe, rotuloGenero } from "./categoria";
import { emailCorporativo } from "./email";
import { dentroDoLimite } from "./limite";

export async function loginAction(formData: FormData) {
  const username = String(formData.get("username") || "")
    .trim()
    .toLowerCase()
    .slice(0, 100);
  const password = String(formData.get("password") || "").slice(0, 200);
  const next = String(formData.get("next") || "/");

  const user = username
    ? await prisma.user.findUnique({ where: { username } })
    : null;

  if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
    // Atraso fixo em falha: inviabiliza tentativa de senhas em massa
    await new Promise((r) => setTimeout(r, 800));
    redirect("/login?erro=1");
  }

  const store = await cookies();
  store.set(SESSION_COOKIE, await createSessionToken(user.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(caminhoInterno(next));
}

// Só aceita caminhos do próprio site ("/admin", "/torneios/x"). Bloqueia "//site.com"
// e "/\\site.com", que o navegador trataria como outro site (redirecionamento aberto).
function caminhoInterno(destino: string): string {
  return /^\/(?![\/\\])/.test(destino) && !/[\r\n]/.test(destino) ? destino : "/";
}

export async function logoutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}

// ===== Gestão de membros (somente o master, dono do site) =====

export async function createUser(formData: FormData) {
  await requireMaster();
  const name = String(formData.get("name") || "").trim();
  const username = String(formData.get("username") || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ".");
  const password = String(formData.get("password") || "");
  if (!name || !username || password.length < 4) {
    redirect("/admin/membros?erro=dados");
  }
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    redirect("/admin/membros?erro=usuario");
  }
  // Todo novo usuário nasce como membro; o master é único.
  await prisma.user.create({
    data: { name, username, role: "member", passwordHash: hashPassword(password) },
  });
  revalidatePath("/admin/membros");
  redirect("/admin/membros?sucesso=1");
}

export async function resetUserPassword(formData: FormData) {
  await requireMaster();
  const id = String(formData.get("id") || "");
  const password = String(formData.get("password") || "");
  if (!id || password.length < 4) return;
  const target = await prisma.user.findUnique({ where: { id } });
  // A senha do master só é trocada pelo próprio, em "Minha conta".
  if (!target || target.role === "master") return;
  await prisma.user.update({
    where: { id },
    data: { passwordHash: hashPassword(password) },
  });
  revalidatePath("/admin/membros");
}

export async function toggleUserActive(formData: FormData) {
  const me = await requireMaster();
  const id = String(formData.get("id") || "");
  if (!id || me.id === id) return; // não desativar a si mesmo
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.role === "master") return; // conta master é intocável
  await prisma.user.update({ where: { id }, data: { active: !user.active } });
  revalidatePath("/admin/membros");
}

export async function deleteUser(formData: FormData) {
  const me = await requireMaster();
  const id = String(formData.get("id") || "");
  if (!id || me.id === id) return; // não excluir a si mesmo
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.role === "master") return; // conta master é intocável
  await prisma.user.delete({ where: { id } });
  revalidatePath("/admin/membros");
}

export async function changeOwnPassword(formData: FormData) {
  const me = await requireUser();
  const current = String(formData.get("current") || "");
  const next = String(formData.get("next") || "");
  if (next.length < 4) redirect("/admin/conta?erro=curta");
  const user = await prisma.user.findUnique({ where: { id: me.id } });
  if (!user || !verifyPassword(current, user.passwordHash)) {
    redirect("/admin/conta?erro=atual");
  }
  await prisma.user.update({
    where: { id: me.id },
    data: { passwordHash: hashPassword(next) },
  });
  redirect("/admin/conta?sucesso=1");
}

export async function createTeam(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") || "").trim();
  const modality = String(formData.get("modality") || "").trim();
  if (!name || !modality) return;
  await prisma.team.create({ data: { name, modality } });
  revalidatePath("/admin/times");
  revalidatePath("/classificacao");
  revalidatePath("/admin/jogos");
}

export async function deleteTeam(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.team.delete({ where: { id } });
  revalidatePath("/admin/times");
  revalidatePath("/classificacao");
  revalidatePath("/agenda");
}

export async function createChampionship(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") || "").trim();
  const season = String(formData.get("season") || "").trim();
  if (!name || !season) return;
  await prisma.championship.create({ data: { name, season } });
  revalidatePath("/admin/jogos");
}

export async function createMatch(formData: FormData) {
  await requireUser();
  const homeTeamId = String(formData.get("homeTeamId") || "");
  const awayTeamId = String(formData.get("awayTeamId") || "");
  const date = String(formData.get("date") || "");
  const location = String(formData.get("location") || "").trim();
  const championshipId = String(formData.get("championshipId") || "");
  if (!homeTeamId || !awayTeamId || !date || homeTeamId === awayTeamId) return;
  await prisma.match.create({
    data: {
      homeTeamId,
      awayTeamId,
      date: new Date(date),
      location: location || null,
      championshipId: championshipId || null,
    },
  });
  revalidatePath("/agenda");
  revalidatePath("/admin/jogos");
}

export async function updateMatchResult(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  const homeScoreRaw = String(formData.get("homeScore") || "");
  const awayScoreRaw = String(formData.get("awayScore") || "");
  const homeScore = homeScoreRaw === "" ? null : Number(homeScoreRaw);
  const awayScore = awayScoreRaw === "" ? null : Number(awayScoreRaw);
  const status = homeScore !== null && awayScore !== null ? "finished" : "scheduled";
  await prisma.match.update({
    where: { id },
    data: { homeScore, awayScore, status },
  });
  revalidatePath("/agenda");
  revalidatePath("/classificacao");
  revalidatePath("/admin/jogos");
}

export async function deleteMatch(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.match.delete({ where: { id } });
  revalidatePath("/agenda");
  revalidatePath("/classificacao");
  revalidatePath("/admin/jogos");
}

const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2MB por foto
const MAX_TOTAL_BYTES = 4 * 1024 * 1024; // limite de upload por comunicado
// Formatos seguros (SVG fica de fora: pode carregar script)
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function createAnnouncement(formData: FormData) {
  await requireUser();
  const title = String(formData.get("title") || "").trim();
  const body = String(formData.get("body") || "").trim();
  if (!title || !body) return;

  // Fotos (opcionais)
  const files = formData
    .getAll("photos")
    .filter((f): f is File => f instanceof File && f.size > 0);

  if (files.length > MAX_PHOTOS) {
    redirect("/admin/comunicados?erro=muitas-fotos");
  }
  let total = 0;
  for (const f of files) {
    total += f.size;
    if (!ALLOWED_IMAGE_MIMES.has(f.type)) {
      redirect("/admin/comunicados?erro=foto-formato");
    }
    if (f.size > MAX_PHOTO_BYTES || total > MAX_TOTAL_BYTES) {
      redirect("/admin/comunicados?erro=foto-grande");
    }
  }

  const images = await Promise.all(
    files.map(async (f) => ({
      data: Buffer.from(await f.arrayBuffer()),
      mime: f.type,
    })),
  );

  await prisma.announcement.create({
    data: {
      title,
      body,
      images: images.length > 0 ? { create: images } : undefined,
    },
  });
  revalidatePath("/");
  revalidatePath("/comunicados");
  revalidatePath("/admin/comunicados");
  redirect("/admin/comunicados?sucesso=1");
}

export async function updateAnnouncement(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const title = String(formData.get("title") || "").trim();
  const body = String(formData.get("body") || "").trim();
  if (!id || !title || !body) return;

  // Imagens existentes marcadas para remover.
  const remover = formData.getAll("removeImage").map(String).filter(Boolean);

  // Novas fotos (opcionais): já chegam redimensionadas pelo PhotoField.
  const files = formData
    .getAll("photos")
    .filter((f): f is File => f instanceof File && f.size > 0);

  let total = 0;
  for (const f of files) {
    total += f.size;
    if (!ALLOWED_IMAGE_MIMES.has(f.type)) {
      redirect("/admin/comunicados?erro=foto-formato");
    }
    if (f.size > MAX_PHOTO_BYTES || total > MAX_TOTAL_BYTES) {
      redirect("/admin/comunicados?erro=foto-grande");
    }
  }

  const existentes = await prisma.announcementImage.count({ where: { announcementId: id } });
  if (existentes - remover.length + files.length > MAX_PHOTOS) {
    redirect("/admin/comunicados?erro=muitas-fotos");
  }

  const novas = await Promise.all(
    files.map(async (f) => ({
      announcementId: id,
      data: Buffer.from(await f.arrayBuffer()),
      mime: f.type,
    })),
  );

  await prisma.$transaction([
    prisma.announcement.update({ where: { id }, data: { title, body } }),
    ...(remover.length > 0
      ? [prisma.announcementImage.deleteMany({ where: { id: { in: remover }, announcementId: id } })]
      : []),
    ...(novas.length > 0 ? [prisma.announcementImage.createMany({ data: novas })] : []),
  ]);

  revalidatePath("/");
  revalidatePath("/comunicados");
  revalidatePath("/admin/comunicados");
  redirect("/admin/comunicados?sucesso=editado");
}

export async function deleteAnnouncement(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.announcement.delete({ where: { id } });
  revalidatePath("/comunicados");
  revalidatePath("/admin/comunicados");
}

// ===== Galeria de fotos =====

export async function addGalleryPhotos(formData: FormData) {
  await requireUser();
  const caption = String(formData.get("caption") || "").trim();

  const files = formData
    .getAll("photos")
    .filter((f): f is File => f instanceof File && f.size > 0);

  if (files.length === 0) redirect("/admin/fotos?erro=sem-foto");
  if (files.length > MAX_PHOTOS) redirect("/admin/fotos?erro=muitas-fotos");

  let total = 0;
  for (const f of files) {
    total += f.size;
    if (!ALLOWED_IMAGE_MIMES.has(f.type)) redirect("/admin/fotos?erro=foto-formato");
    if (f.size > MAX_PHOTO_BYTES || total > MAX_TOTAL_BYTES) {
      redirect("/admin/fotos?erro=foto-grande");
    }
  }

  const photos = await Promise.all(
    files.map(async (f) => ({
      caption: caption || null,
      data: Buffer.from(await f.arrayBuffer()),
      mime: f.type,
    })),
  );
  await prisma.galleryPhoto.createMany({ data: photos });
  revalidatePath("/fotos");
  revalidatePath("/admin/fotos");
  redirect("/admin/fotos?sucesso=1");
}

export async function deleteGalleryPhoto(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.galleryPhoto.delete({ where: { id } });
  revalidatePath("/fotos");
  revalidatePath("/admin/fotos");
}

export async function createPoll(formData: FormData) {
  await requireUser();
  const question = String(formData.get("question") || "").trim();
  const optionsRaw = String(formData.get("options") || "");
  const options = optionsRaw
    .split("\n")
    .map((o) => o.trim())
    .filter(Boolean);
  if (!question || options.length < 2) return;
  await prisma.poll.create({
    data: { question, options: { create: options.map((text) => ({ text })) } },
  });
  revalidatePath("/enquetes");
  revalidatePath("/admin/enquetes");
}

// Edita a enquete: pergunta, texto das opções (mantém os votos), remove
// opções e adiciona novas.
export async function updatePoll(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const question = String(formData.get("question") || "").trim();
  if (!id || !question) return;

  const removeSet = new Set(formData.getAll("removeOption").map(String));
  const optionIds = String(formData.get("optionIds") || "")
    .split(",")
    .filter(Boolean);
  const novas = String(formData.get("newOptions") || "")
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);

  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.poll.update({ where: { id }, data: { question } }),
  ];
  for (const oid of optionIds) {
    if (removeSet.has(oid)) {
      ops.push(prisma.pollOption.delete({ where: { id: oid } }));
    } else {
      const t = String(formData.get(`opt_${oid}`) || "").trim();
      if (t) ops.push(prisma.pollOption.update({ where: { id: oid }, data: { text: t } }));
    }
  }
  if (novas.length > 0) {
    ops.push(prisma.pollOption.createMany({ data: novas.map((text) => ({ pollId: id, text })) }));
  }
  await prisma.$transaction(ops);

  revalidatePath("/");
  revalidatePath("/enquetes");
  revalidatePath("/admin/enquetes");
  redirect("/admin/enquetes?enquete=salva");
}

export async function deletePoll(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.poll.delete({ where: { id } });
  revalidatePath("/enquetes");
  revalidatePath("/admin/enquetes");
}

// Pública: o atleta sugere uma modalidade que não está entre as opções.
export async function suggestPollModality(formData: FormData) {
  // De onde veio (home "/" ou "/enquetes"), para voltar ao mesmo lugar.
  // Só aceita os dois destinos conhecidos: um valor livre como "//outro-site.com"
  // viraria um redirecionamento para fora do site.
  const from = String(formData.get("from") || "") === "/" ? "/" : "/enquetes";
  const pollId = String(formData.get("pollId") || "");
  // Na página de enquetes, volta direto para a enquete em que a pessoa sugeriu.
  const extra = from === "/enquetes" && pollId ? `&p=${encodeURIComponent(pollId)}` : "";
  // honeypot anti-spam
  if (String(formData.get("website") || "")) {
    redirect(`${from}?sugestao=ok${extra}`);
  }
  const text = String(formData.get("text") || "").trim().slice(0, 80);
  if (!pollId || text.length < 2) {
    redirect(`${from}?sugestao=curta${extra}`);
  }
  const poll = await prisma.poll.findUnique({ where: { id: pollId }, select: { id: true } });
  if (!poll) redirect(from);
  if (!(await dentroDoLimite("enquete-sugestao", 10, 3600))) {
    redirect(`${from}?sugestao=limite${extra}`);
  }
  await prisma.pollSuggestion.create({ data: { pollId, text } });
  revalidatePath("/admin/enquetes");
  redirect(`${from}?sugestao=ok${extra}`);
}

// Comissão corrige o texto de uma sugestão (ex: erro de digitação).
export async function updatePollSuggestion(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const text = String(formData.get("text") || "").trim().slice(0, 80);
  if (!id || text.length < 2) return;
  await prisma.pollSuggestion.update({ where: { id }, data: { text } });
  revalidatePath("/admin/enquetes");
}

export async function deletePollSuggestion(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.pollSuggestion.delete({ where: { id } });
  revalidatePath("/admin/enquetes");
}

export async function votePoll(formData: FormData) {
  const optionId = String(formData.get("optionId") || "");
  const pollId = String(formData.get("pollId") || "");
  if (!optionId || !pollId) return;

  const store = await cookies();
  const votedCookie = store.get("voted_polls")?.value ?? "";
  const votedPolls = votedCookie ? votedCookie.split(",").filter(Boolean) : [];
  if (votedPolls.includes(pollId)) {
    redirect(`/enquetes?erro=ja-votou&p=${encodeURIComponent(pollId)}`);
  }

  // A opção precisa pertencer mesmo a esta enquete (evita voto forjado).
  const option = await prisma.pollOption.findUnique({
    where: { id: optionId },
    select: { pollId: true },
  });
  if (!option || option.pollId !== pollId) {
    redirect("/enquetes");
  }

  // O cookie barra o voto repetido no mesmo navegador. Para quem limpa os
  // cookies ou usa robô, há um teto de votos por hora vindos do mesmo lugar
  // (folgado, porque o Wi-Fi da empresa inteira sai com um IP só).
  if (!(await dentroDoLimite(`voto:${pollId}`, 200, 3600))) {
    redirect(`/enquetes?erro=limite&p=${encodeURIComponent(pollId)}`);
  }

  await prisma.pollOption.update({
    where: { id: optionId },
    data: { votes: { increment: 1 } },
  });

  store.set("voted_polls", [...votedPolls, pollId].join(","), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  revalidatePath("/enquetes");
  revalidatePath("/");
  redirect(`/enquetes?sucesso=voto-registrado&p=${encodeURIComponent(pollId)}`);
}

// ===== Entre Empresas: Modalidades =====

export async function createModality(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const info = String(formData.get("info") || "").trim();
  const order = Number(formData.get("order") || 0);
  if (!name) return;
  await prisma.modality.create({
    data: {
      name,
      description: description || null,
      info: info || null,
      order: Number.isFinite(order) ? order : 0,
    },
  });
  revalidatePath("/entre-empresas");
  revalidatePath("/admin/entre-empresas");
}

export async function updateModality(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const info = String(formData.get("info") || "").trim();
  const order = Number(formData.get("order") || 0);
  if (!name) return;
  await prisma.modality.update({
    where: { id },
    data: {
      name,
      description: description || null,
      info: info || null,
      order: Number.isFinite(order) ? order : 0,
    },
  });
  revalidatePath("/entre-empresas");
  revalidatePath("/admin/entre-empresas");
}

export async function deleteModality(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.modality.delete({ where: { id } });
  revalidatePath("/entre-empresas");
  revalidatePath("/admin/entre-empresas");
  revalidatePath("/calendario");
}

// ===== Entre Empresas: Inscritos =====

export async function createRegistration(formData: FormData) {
  await requireUser();
  const modalityId = String(formData.get("modalityId") || "");
  const companyName = String(formData.get("companyName") || "").trim();
  const responsible = String(formData.get("responsible") || "").trim();
  const contact = String(formData.get("contact") || "").trim();
  const genero = lerGenero(formData.get("gender"));
  const camisa = lerTamanho(formData.get("shirtSize"));
  const short = lerTamanho(formData.get("shortsSize"));
  if (!modalityId || !companyName) return;
  const [comGenero, comTamanho] = await Promise.all([temColunaGeneroElenco(), temColunasTamanho()]);
  await prisma.registration.create({
    data: {
      modalityId,
      companyName: companyName.slice(0, 120),
      // Sem a coluna de sexo (SQL não rodado), o sexo vai no começo da
      // Posição/Info, que é de onde a tela também sabe ler.
      responsible:
        [
          !comGenero && genero ? rotuloGenero(genero) : "",
          responsible,
          comTamanho ? "" : textoTamanhos(camisa, short),
        ]
          .filter(Boolean)
          .join(" · ")
          .slice(0, 200) || null,
      contact: contact.slice(0, 200) || null,
      ...(comGenero ? { gender: genero } : {}),
      ...(comTamanho ? { shirtSize: camisa, shortsSize: short } : {}),
    },
    select: { id: true },
  });
  revalidatePath("/entre-empresas");
  revalidatePath("/admin/entre-empresas");
}

// Corrige o sexo de um atleta (todas as linhas dele no elenco atual).
export async function definirGeneroAtleta(formData: FormData) {
  await requireUser();
  const ids = String(formData.get("ids") || "").split(",").filter(Boolean).slice(0, 50);
  const genero = lerGenero(formData.get("gender"));
  if (ids.length === 0 || !genero || !(await temColunaGeneroElenco())) return;
  await prisma.registration.updateMany({ where: { id: { in: ids } }, data: { gender: genero } });
  revalidatePath("/admin/entre-empresas");
}

// Ano da temporada que está sendo montada (aparece na inscrição e no elenco).
export async function salvarTemporada(formData: FormData) {
  await requireUser();
  const ano = lerTemporada(formData.get("ano"));
  if (!ano) redirect("/admin/entre-empresas?erro=ano");
  await setTemporadaAtual(ano);
  revalidatePath("/admin/entre-empresas");
  revalidatePath("/admin/inscricoes");
  revalidatePath("/inscricao");
  revalidatePath("/entre-empresas");
  redirect("/admin/entre-empresas?temporada=salva");
}

export async function deleteRegistration(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.registration.deleteMany({ where: { id } });
  revalidatePath("/entre-empresas");
  revalidatePath("/admin/entre-empresas");
}

// ===== Calendário =====

export async function createCalendarEvent(formData: FormData) {
  await requireUser();
  const title = String(formData.get("title") || "").trim();
  const date = String(formData.get("date") || "");
  const modalityId = String(formData.get("modalityId") || "");
  const location = String(formData.get("location") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const { parseDataLocal } = await import("./datas");
  const quando = parseDataLocal(date);
  if (!title || !quando) return;
  await prisma.calendarEvent.create({
    data: {
      title,
      date: quando,
      modalityId: modalityId || null,
      location: location || null,
      description: description || null,
    },
  });
  revalidatePath("/calendario");
  revalidatePath("/admin/calendario");
}

export async function deleteCalendarEvent(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.calendarEvent.delete({ where: { id } });
  revalidatePath("/calendario");
  revalidatePath("/admin/calendario");
}

// ===== Materiais (estoque) =====

export async function createMaterial(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") || "").trim();
  const category = String(formData.get("category") || "").trim();
  const quantity = Number(formData.get("quantity") || 0);
  const notes = String(formData.get("notes") || "").trim();
  if (!name) return;
  await prisma.material.create({
    data: {
      name,
      category: category || null,
      quantity: Number.isFinite(quantity) ? quantity : 0,
      notes: notes || null,
    },
  });
  revalidatePath("/materiais");
  revalidatePath("/admin/materiais");
}

export async function updateMaterialQuantity(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const quantity = Number(formData.get("quantity") || 0);
  if (!id) return;
  await prisma.material.update({
    where: { id },
    data: { quantity: Number.isFinite(quantity) ? quantity : 0 },
  });
  revalidatePath("/materiais");
  revalidatePath("/admin/materiais");
}

export async function deleteMaterial(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.material.delete({ where: { id } });
  revalidatePath("/materiais");
  revalidatePath("/admin/materiais");
}

// ===== Uniformes / itens controlados (quem está com o quê) =====

export async function createTrackedItem(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") || "").trim();
  const category = String(formData.get("category") || "").trim();
  const notes = String(formData.get("notes") || "").trim();
  if (!name) return;
  await prisma.trackedItem.create({
    data: { name, category: category || null, notes: notes || null },
  });
  revalidatePath("/uniformes");
  revalidatePath("/admin/uniformes");
}

// Empresta o item para alguém (registra quem está com ele)
export async function lendTrackedItem(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const holderName = String(formData.get("holderName") || "").trim();
  if (!id || !holderName) return;
  await prisma.trackedItem.update({
    where: { id },
    data: { holderName, since: new Date() },
  });
  revalidatePath("/uniformes");
  revalidatePath("/admin/uniformes");
}

// Marca como devolvido (disponível na comissão)
export async function returnTrackedItem(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.trackedItem.update({
    where: { id },
    data: { holderName: null, since: null },
  });
  revalidatePath("/uniformes");
  revalidatePath("/admin/uniformes");
}

export async function deleteTrackedItem(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.trackedItem.delete({ where: { id } });
  revalidatePath("/uniformes");
  revalidatePath("/admin/uniformes");
}

// ===== Sugestões dos atletas =====

// Pública: qualquer atleta pode enviar (nome opcional).
export async function createSuggestion(formData: FormData) {
  // honeypot anti-spam: campo invisível que humanos não preenchem
  if (String(formData.get("website") || "")) {
    redirect("/sugestoes?sucesso=1");
  }
  const name = String(formData.get("name") || "").trim().slice(0, 80);
  const message = String(formData.get("message") || "").trim().slice(0, 2000);
  if (message.length < 5) {
    redirect("/sugestoes?erro=curta");
  }
  // No máximo 5 sugestões por hora do mesmo lugar (barra envio em massa).
  if (!(await dentroDoLimite("sugestao", 5, 3600))) {
    redirect("/sugestoes?erro=limite");
  }
  await prisma.suggestion.create({ data: { name: name || null, message } });
  revalidatePath("/admin/sugestoes");
  redirect("/sugestoes?sucesso=1");
}

export async function updateSuggestionStatus(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "");
  if (!id || !["nova", "analise", "concluida"].includes(status)) return;
  await prisma.suggestion.update({ where: { id }, data: { status } });
  revalidatePath("/admin/sugestoes");
}

export async function deleteSuggestion(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.suggestion.delete({ where: { id } });
  revalidatePath("/admin/sugestoes");
}

// ===== Resultados / conquistas =====

export async function createResult(formData: FormData) {
  await requireUser();
  const event = String(formData.get("event") || "").trim();
  const modality = String(formData.get("modality") || "").trim();
  const placement = String(formData.get("placement") || "").trim();
  const medalRaw = String(formData.get("medal") || "");
  const medal = ["ouro", "prata", "bronze"].includes(medalRaw) ? medalRaw : null;
  const year = Number(formData.get("year") || new Date().getFullYear());
  const note = String(formData.get("note") || "").trim();
  if (!event || !modality || !placement) return;
  await prisma.result.create({
    data: {
      event,
      modality,
      placement,
      medal,
      year: Number.isFinite(year) ? year : new Date().getFullYear(),
      note: note || null,
    },
  });
  revalidatePath("/resultados");
  revalidatePath("/admin/resultados");
}

export async function deleteResult(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.result.delete({ where: { id } });
  revalidatePath("/resultados");
  revalidatePath("/admin/resultados");
}

// ===== Membros da comissão (vitrine "A Comissão") =====

export async function createCommissionMember(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") || "").trim();
  const role = String(formData.get("role") || "").trim();
  const whatsapp = String(formData.get("whatsapp") || "").trim();
  const order = Number(formData.get("order") || 0);
  if (!name || !role) return;

  const photo = formData.get("photo");
  let photoData: Buffer | null = null;
  let photoMime: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    if (!ALLOWED_IMAGE_MIMES.has(photo.type) || photo.size > 2 * 1024 * 1024) {
      redirect("/admin/comissao?erro=foto");
    }
    photoData = Buffer.from(await photo.arrayBuffer());
    photoMime = photo.type;
  }

  await prisma.commissionMember.create({
    data: {
      name,
      role,
      whatsapp: whatsapp || null,
      order: Number.isFinite(order) ? order : 0,
      photoData,
      photoMime,
    },
  });
  revalidatePath("/comissao");
  revalidatePath("/admin/comissao");
  revalidatePath("/");
}

export async function updateCommissionMember(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  const name = String(formData.get("name") || "").trim();
  const role = String(formData.get("role") || "").trim();
  const whatsapp = String(formData.get("whatsapp") || "").trim();
  const order = Number(formData.get("order") || 0);
  if (!name || !role) {
    redirect("/admin/comissao?erro=dados");
  }

  const data: {
    name: string;
    role: string;
    whatsapp: string | null;
    order: number;
    photoData?: Buffer;
    photoMime?: string;
  } = {
    name,
    role,
    whatsapp: whatsapp || null,
    order: Number.isFinite(order) ? order : 0,
  };

  // Foto é opcional: só troca se enviarem uma nova.
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (!ALLOWED_IMAGE_MIMES.has(photo.type) || photo.size > 2 * 1024 * 1024) {
      redirect("/admin/comissao?erro=foto");
    }
    data.photoData = Buffer.from(await photo.arrayBuffer());
    data.photoMime = photo.type;
  }

  await prisma.commissionMember.update({ where: { id }, data });
  revalidatePath("/comissao");
  revalidatePath("/admin/comissao");
  revalidatePath("/");
  redirect("/admin/comissao?sucesso=editado");
}

export async function deleteCommissionMember(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.commissionMember.delete({ where: { id } });
  revalidatePath("/comissao");
  revalidatePath("/admin/comissao");
}

// ===== Inscrições online =====

export async function toggleInscricoes(formData: FormData) {
  await requireUser();
  const abrir = String(formData.get("abrir") || "") === "1";
  const { setInscricoesAbertas } = await import("./settings");
  await setInscricoesAbertas(abrir);
  revalidatePath("/admin/inscricoes");
  revalidatePath("/inscricao");
  revalidatePath("/");
}


export async function createEnrollment(formData: FormData) {
  // honeypot anti-spam
  if (String(formData.get("website") || "")) {
    redirect("/inscricao?sucesso=1");
  }
  const { isInscricoesAbertas } = await import("./settings");
  if (!(await isInscricoesAbertas())) {
    redirect("/inscricao?erro=fechado");
  }
  const [comEmail, comGenero, comTamanho] = await Promise.all([
    temColunasEmail(),
    temColunaGenero(),
    temColunasTamanho(),
  ]);

  // Obrigatórios: nome, e-mail corporativo, categoria (masc/fem), pelo menos
  // uma modalidade e os tamanhos de camisa e short. WhatsApp é opcional.
  // Nascimento e setor ficaram para depois, mas continuam aceitos se vierem.
  const name = String(formData.get("name") || "").trim().replace(/\s+/g, " ").slice(0, 100);
  const phone = String(formData.get("phone") || "").trim().slice(0, 30);
  const birthDate = String(formData.get("birthDate") || "").trim().slice(0, 10) || null;
  const sector = String(formData.get("sector") || "").trim().slice(0, 100) || null;
  const camisa = lerTamanho(formData.get("shirtSize"));
  const short = lerTamanho(formData.get("shortsSize"));
  const genero = lerGenero(formData.get("gender"));
  const modalityIds = [...new Set(formData.getAll("modalidades").map(String).filter(Boolean))].slice(0, 50);

  if (name.length < 3 || modalityIds.length === 0) {
    redirect("/inscricao?erro=dados");
  }
  if (comGenero && !genero) {
    redirect("/inscricao?erro=categoria");
  }
  if (!camisa || !short) {
    redirect("/inscricao?erro=tamanho");
  }
  const digitosFone = phone.replace(/\D/g, "");
  if (digitosFone.length > 0 && digitosFone.length < 10) {
    redirect("/inscricao?erro=whatsapp");
  }
  // E-mail corporativo obrigatório (quando as colunas já existem no banco).
  const email = comEmail ? emailCorporativo(String(formData.get("email") || "")) : null;
  if (comEmail && !email) {
    redirect("/inscricao?erro=email");
  }
  if (!(await dentroDoLimite("inscricao-atleta", 3000, 3600))) {
    redirect("/inscricao?erro=limite");
  }

  const encontradas = await prisma.modality.findMany({
    where: { id: { in: modalityIds } },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  // Só as modalidades da categoria da pessoa (ou mistas). O navegador já
  // esconde as outras; aqui é a garantia.
  const mods = encontradas.filter((m) => modalidadeServe(m.name, genero));
  if (mods.length === 0) {
    redirect("/inscricao?erro=dados");
  }

  // Uma inscrição por pessoa: mesmo e-mail ou WhatsApp já em análise ou aprovado.
  const normFone = (f: string) => {
    const d = f.replace(/\D/g, "");
    return d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
  };
  const digitos = normFone(phone);
  const existentes: { phone: string | null; email?: string | null }[] = await prisma.enrollment.findMany({
    where: { status: { in: ["pendente", "aprovada"] } },
    select: { phone: true, ...(comEmail ? { email: true } : {}) },
  });
  if (
    existentes.some(
      (e) => (digitos.length >= 10 && normFone(e.phone ?? "") === digitos) || (email && e.email === email),
    )
  ) {
    redirect("/inscricao?erro=ja-inscrito");
  }

  const criada = await prisma.enrollment.create({
    select: { id: true, createdAt: true },
    data: {
      name,
      birthDate,
      phone: phone || null,
      ...(comEmail ? { email } : {}),
      ...(comGenero ? { gender: genero } : {}),
      sector,
      // Sem a coluna do short (SQL não rodado), os dois vão juntos no campo
      // da camisa: "M · Short G".
      ...(comTamanho ? { shirtSize: camisa, shortsSize: short } : { shirtSize: `${camisa} · Short ${short}` }),
      modalityIds: mods.map((m) => m.id).join(","),
      modalityNames: mods.map((m) => m.name).join(", "),
    },
  });

  // Duas inscrições da mesma pessoa chegando no mesmo instante (ex: dois
  // aparelhos) passam juntas pela conferência acima. Depois de gravar, quem
  // não for a primeira desfaz a sua: fica sempre só uma.
  if (comEmail && email) {
    const primeira = await prisma.enrollment.findFirst({
      where: { email, status: { in: ["pendente", "aprovada"] } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    if (primeira && primeira.id !== criada.id) {
      await prisma.enrollment.delete({ where: { id: criada.id }, select: { id: true } });
      redirect("/inscricao?erro=ja-inscrito");
    }
  }

  after(() =>
    notifyWebhook("entre-empresas.inscricao", {
      nome: name,
      email,
      categoria: genero,
      telefone: phone || null,
      camisa,
      short,
      modalidades: mods.map((m) => m.name),
    }),
  );
  revalidatePath("/admin/inscricoes");
  revalidatePath("/inscricao");
  // As modalidades escolhidas vão no endereço só para a tela de sucesso listar
  // os nomes (são ids de modalidade, informação pública).
  redirect(`/inscricao?sucesso=1&m=${mods.map((m) => m.id).join(",")}`);
}

export async function approveEnrollment(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  const [comEmail, comGenero, comTamanho] = await Promise.all([
    temColunasEmail(),
    temColunaGenero(),
    temColunasTamanho(),
  ]);
  const achada = await prisma.enrollment.findUnique({
    where: { id },
    omit: { email: !comEmail, gender: !comGenero, shortsSize: !comTamanho },
  });
  const enr = achada as
    | (NonNullable<typeof achada> & { email?: string | null; gender?: string | null; shortsSize?: string | null })
    | null;
  if (!enr || enr.status !== "pendente") return;

  const ids = enr.modalityIds.split(",").filter(Boolean);
  const comGeneroElenco = await temColunaGeneroElenco();
  // Camisa e short: colunas próprias ou o formato junto "M · Short G".
  const { camisa, short } = tamanhosDaInscricao(enr.shirtSize, enr.shortsSize);
  const genero = lerGenero(enr.gender);
  const responsible =
    [
      // Sexo tem coluna própria no elenco; sem ela, vai como rótulo na Posição/Info.
      genero && !comGeneroElenco ? rotuloGenero(genero) : "",
      enr.birthDate ? `Nasc. ${enr.birthDate.split("-").reverse().join("/")}` : "",
      enr.sector || "",
      // Tamanhos têm coluna própria no elenco; sem ela, vão na Posição/Info.
      comTamanho ? "" : textoTamanhos(camisa, short),
    ]
      .filter(Boolean)
      .join(" · ") || null;
  const contato = [enr.phone || enr.contact, enr.email].filter(Boolean).join(" · ") || null;

  // Marca como aprovada só se ainda estiver pendente: dois cliques (ou dois
  // membros aprovando ao mesmo tempo) não colocam a pessoa duas vezes no elenco.
  const travou = await prisma.enrollment.updateMany({
    where: { id, status: "pendente" },
    data: { status: "aprovada" },
  });
  if (travou.count === 0) return;

  // Modalidade apagada depois da inscrição não entra (e não quebra a aprovação).
  const existentes = await prisma.modality.findMany({ where: { id: { in: ids } }, select: { id: true } });
  const validas = new Set(existentes.map((m) => m.id));

  try {
    // Cria a inscrição no elenco de cada modalidade escolhida
    await prisma.registration.createMany({
      data: ids
        .filter((modalityId) => validas.has(modalityId))
        .map((modalityId) => ({
          modalityId,
          companyName: enr.name,
          responsible,
          contact: contato,
          ...(comGeneroElenco ? { gender: genero } : {}),
          ...(comTamanho ? { shirtSize: camisa, shortsSize: short } : {}),
        })),
    });
  } catch (e) {
    // Não conseguiu colocar no elenco: volta para "em análise" para tentar de novo.
    await prisma.enrollment.update({ where: { id }, data: { status: "pendente" } });
    throw e;
  }

  revalidatePath("/admin/inscricoes");
  revalidatePath("/entre-empresas");
}

export async function rejectEnrollment(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  // updateMany: se outra pessoa já apagou, não dá erro.
  await prisma.enrollment.updateMany({ where: { id }, data: { status: "recusada" } });
  revalidatePath("/admin/inscricoes");
}

export async function deleteEnrollment(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.enrollment.deleteMany({ where: { id } });
  revalidatePath("/admin/inscricoes");
}

// Nova temporada: limpa a fila de inscrições (pedidos pendentes/históricos).
export async function clearEnrollments() {
  await requireUser();
  await prisma.enrollment.deleteMany({});
  revalidatePath("/admin/inscricoes");
  redirect("/admin/inscricoes?limpou=inscricoes");
}

// Encerrar temporada: o elenco atual vai para o histórico (com o ano e o nome
// da modalidade daquele ano) e a lista ativa fica livre para a próxima.
// Nada é perdido: o histórico fica só para consulta da comissão.
export async function arquivarElenco(formData: FormData) {
  await requireUser();
  const ano = lerTemporada(formData.get("ano"));
  if (!ano) redirect("/admin/entre-empresas?erro=ano#temporada");
  if (!(await temTabelaHistorico())) redirect("/admin/entre-empresas?erro=sql#temporada");

  const [comGenero, comTamanho] = await Promise.all([temColunaGeneroElenco(), temColunasTamanho()]);
  const ativos = (await prisma.registration.findMany({
    include: { modality: { select: { name: true } } },
    omit: { gender: !comGenero, shirtSize: !comTamanho, shortsSize: !comTamanho },
  })) as (Awaited<ReturnType<typeof prisma.registration.findMany>>[number] & {
    modality: { name: string };
    gender?: string | null;
    shirtSize?: string | null;
    shortsSize?: string | null;
  })[];
  if (ativos.length > 0) {
    await prisma.$transaction([
      prisma.athleteHistory.createMany({
        data: ativos.map((r) => ({
          season: ano,
          name: r.companyName,
          gender: generoDoAtleta({
            gender: r.gender,
            responsible: r.responsible,
            modalidade: r.modality.name,
          }),
          modalityName: r.modality.name,
          // O histórico não tem coluna de tamanho: guarda junto da Posição/Info.
          info: [r.responsible, textoTamanhos(r.shirtSize, r.shortsSize)].filter(Boolean).join(" · ") || null,
          contact: r.contact,
        })),
      }),
      prisma.registration.deleteMany({ where: { id: { in: ativos.map((r) => r.id) } } }),
    ]);
  }
  // Guardou a temporada atual (ou uma futura): a próxima passa a ser a atual.
  if (ano >= (await getTemporadaAtual())) await setTemporadaAtual(ano + 1);
  revalidatePath("/entre-empresas");
  revalidatePath("/admin/entre-empresas");
  revalidatePath("/admin/inscricoes");
  revalidatePath("/inscricao");
  redirect(`/admin/entre-empresas?arquivou=${ano}&n=${ativos.length}#temporada`);
}

// ===== Confirmação de presença (RSVP) =====

export async function createRsvp(formData: FormData) {
  // honeypot anti-spam
  if (String(formData.get("website") || "")) {
    redirect("/calendario?rsvp=ok");
  }
  const eventId = String(formData.get("eventId") || "");
  const name = String(formData.get("name") || "").trim().slice(0, 80);
  const going = String(formData.get("going") || "1") === "1";
  if (!eventId || !name) {
    redirect("/calendario?rsvp=dados");
  }

  const store = await cookies();
  const cookieName = "rsvp_events";
  const done = (store.get(cookieName)?.value || "").split(",").filter(Boolean);
  if (done.includes(eventId)) {
    redirect(`/calendario?rsvp=ja#dia`);
  }
  if (!(await dentroDoLimite("presenca", 100, 3600))) {
    redirect("/calendario?rsvp=limite");
  }

  await prisma.eventRsvp.create({ data: { eventId, name, going } });

  store.set(cookieName, [...done, eventId].join(","), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  revalidatePath("/calendario");
  revalidatePath("/admin/presencas");
  redirect("/calendario?rsvp=ok");
}

export async function deleteRsvp(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.eventRsvp.delete({ where: { id } });
  revalidatePath("/admin/presencas");
}

// ===== Kits e saídas de equipamento =====

export async function createKit(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") || "").trim();
  const items = String(formData.get("items") || "").trim();
  if (!name || !items) return;
  await prisma.equipmentKit.create({ data: { name, items } });
  revalidatePath("/admin/saidas");
}

export async function deleteKit(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.equipmentKit.delete({ where: { id } });
  revalidatePath("/admin/saidas");
}

export async function createCheckout(formData: FormData) {
  await requireUser();
  const eventId = String(formData.get("eventId") || "");
  const manualTitle = String(formData.get("title") || "").trim();
  const manualDate = String(formData.get("date") || "");
  const responsible = String(formData.get("responsible") || "").trim();
  const kitId = String(formData.get("kitId") || "");

  const { parseDataLocal } = await import("./datas");
  let title = manualTitle;
  let date: Date | null = manualDate ? parseDataLocal(manualDate) : null;

  if (eventId) {
    const ev = await prisma.calendarEvent.findUnique({ where: { id: eventId } });
    if (ev) {
      title = ev.title;
      date = ev.date;
    }
  }
  if (!title || !date) {
    redirect("/admin/saidas?erro=dados");
  }

  let itemNames: string[] = [];
  if (kitId) {
    const kit = await prisma.equipmentKit.findUnique({ where: { id: kitId } });
    if (kit) {
      itemNames = kit.items
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  await prisma.checkout.create({
    data: {
      title,
      date,
      eventId: eventId || null,
      responsible: responsible || null,
      items: itemNames.length > 0 ? { create: itemNames.map((name) => ({ name })) } : undefined,
    },
  });
  revalidatePath("/admin/saidas");
  redirect("/admin/saidas?sucesso=1");
}

export async function addCheckoutItem(formData: FormData) {
  await requireUser();
  const checkoutId = String(formData.get("checkoutId") || "");
  const name = String(formData.get("name") || "").trim();
  if (!checkoutId || !name) return;
  await prisma.checkoutItem.create({ data: { checkoutId, name } });
  revalidatePath("/admin/saidas");
}

export async function toggleCheckoutItem(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const field = String(formData.get("field") || ""); // "taken" | "returned"
  if (!id || !["taken", "returned"].includes(field)) return;
  const item = await prisma.checkoutItem.findUnique({ where: { id } });
  if (!item) return;
  await prisma.checkoutItem.update({
    where: { id },
    data: field === "taken" ? { taken: !item.taken } : { returned: !item.returned },
  });
  revalidatePath("/admin/saidas");
}

export async function deleteCheckoutItem(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.checkoutItem.delete({ where: { id } });
  revalidatePath("/admin/saidas");
}

export async function setCheckoutStatus(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "");
  if (!id || !["aberto", "devolvido"].includes(status)) return;
  await prisma.checkout.update({ where: { id }, data: { status } });
  revalidatePath("/admin/saidas");
}

export async function deleteCheckout(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.checkout.delete({ where: { id } });
  revalidatePath("/admin/saidas");
}

// ===== Torneios internos (ex: Torneio de Truco, CS) =====

// Normaliza as perguntas extras (uma por linha, sem vazias).
function limparPerguntas(raw: string): string | null {
  const linhas = raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);
  return linhas.length > 0 ? linhas.join("\n") : null;
}

// Gera o "apelido" da URL a partir do título (sem acento, só letras/números/hífen).
function slugify(s: string): string {
  const base = s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base || "torneio";
}

// Garante que o slug seja único (se já existir, vira "nome-2", "nome-3"...).
async function slugUnico(base: string, excluirId?: string): Promise<string> {
  let slug = base;
  for (let n = 2; ; n++) {
    const existe = await prisma.tournament.findFirst({
      where: { slug, ...(excluirId ? { NOT: { id: excluirId } } : {}) },
      select: { id: true },
    });
    if (!existe) return slug;
    slug = `${base}-${n}`;
  }
}

// Arquivo do regulamento: PDF ou imagem, até 3 MB (o envio inteiro tem limite
// de ~4,5 MB na Vercel, e o cartaz pode ir junto no mesmo formulário).
const RULES_MIMES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const RULES_MAX_BYTES = 3 * 1024 * 1024;

type ArquivoRegulamento = { data: Buffer; mime: string; name: string };

// Lê o arquivo do regulamento do formulário. Retorna null se não veio arquivo
// e "invalido" se o formato/tamanho não for aceito.
async function lerArquivoRegulamento(
  formData: FormData,
): Promise<ArquivoRegulamento | null | "invalido"> {
  const f = formData.get("rulesFile");
  if (!(f instanceof File) || f.size === 0) return null;
  if (!RULES_MIMES.has(f.type) || f.size > RULES_MAX_BYTES) return "invalido";
  const name = (f.name || "regulamento").replace(/[^\w.\- ]+/g, "_").slice(0, 120);
  return { data: Buffer.from(await f.arrayBuffer()), mime: f.type, name };
}

function revalidarTorneios() {
  revalidatePath("/torneios", "layout");
  revalidatePath("/admin/torneios", "layout");
  revalidatePath("/calendario");
  revalidatePath("/");
}

export async function createTournament(formData: FormData) {
  await requireUser();
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const location = String(formData.get("location") || "").trim();
  const dateRaw = String(formData.get("date") || "");
  const questions = limparPerguntas(String(formData.get("questions") || ""));
  const categories = limparPerguntas(String(formData.get("categories") || ""));
  const rules = String(formData.get("rules") || "").trim().slice(0, 8000) || null;
  if (!title) redirect("/admin/torneios/novo?erro=titulo");

  // Cartaz/foto do torneio (opcional). Chega já reduzida pelo PhotoField.
  const photo = formData.get("photo");
  let photoData: Buffer | null = null;
  let photoMime: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    if (!ALLOWED_IMAGE_MIMES.has(photo.type) || photo.size > 2 * 1024 * 1024) {
      redirect("/admin/torneios/novo?erro=foto");
    }
    photoData = Buffer.from(await photo.arrayBuffer());
    photoMime = photo.type;
  }

  const arquivo = await lerArquivoRegulamento(formData);
  if (arquivo === "invalido") redirect("/admin/torneios/novo?erro=regulamento");
  if (arquivo && !(await temColunasArquivoRegulamento())) redirect("/admin/torneios/novo?erro=banco");

  const { parseDataLocal } = await import("./datas");
  const slug = await slugUnico(slugify(title));
  const criado = await prisma.tournament.create({
    data: {
      title,
      slug,
      description: description || null,
      location: location || null,
      date: dateRaw ? parseDataLocal(dateRaw) : null,
      questions,
      categories,
      rules,
      open: true,
      photoData,
      photoMime,
      ...(arquivo ? { rulesData: arquivo.data, rulesMime: arquivo.mime, rulesName: arquivo.name } : {}),
    },
    select: { id: true },
  });
  revalidarTorneios();
  redirect(`/admin/torneios/${criado.id}?ok=criado`);
}

export async function updateTournament(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  const title = String(formData.get("title") || "").trim();
  if (!id) redirect("/admin/torneios");
  const voltarErro = (codigo: string) => redirect(`/admin/torneios/${id}?aba=editar&erro=${codigo}`);
  if (!title) voltarErro("titulo");
  const description = String(formData.get("description") || "").trim();
  const location = String(formData.get("location") || "").trim();
  const dateRaw = String(formData.get("date") || "");
  const questions = limparPerguntas(String(formData.get("questions") || ""));
  const categories = limparPerguntas(String(formData.get("categories") || ""));
  const rules = String(formData.get("rules") || "").trim().slice(0, 8000) || null;
  const { parseDataLocal } = await import("./datas");

  const data: Prisma.TournamentUpdateInput = {
    title,
    description: description || null,
    location: location || null,
    date: dateRaw ? parseDataLocal(dateRaw) : null,
    questions,
    categories,
    rules,
  };

  // Slug: mantém estável (não muda ao editar o título, pra não quebrar links já
  // divulgados). Só gera se o torneio ainda não tiver um (caso legado).
  const atual = await prisma.tournament.findUnique({ where: { id }, select: { slug: true } });
  if (!atual) redirect("/admin/torneios");
  if (!atual.slug) {
    data.slug = await slugUnico(slugify(title), id);
  }

  // Foto: troca só se enviarem uma nova; remove se marcaram "remover".
  if (String(formData.get("removePhoto") || "")) {
    data.photoData = null;
    data.photoMime = null;
  } else {
    const photo = formData.get("photo");
    if (photo instanceof File && photo.size > 0) {
      if (!ALLOWED_IMAGE_MIMES.has(photo.type) || photo.size > 2 * 1024 * 1024) {
        voltarErro("foto");
      }
      data.photoData = Buffer.from(await (photo as File).arrayBuffer());
      data.photoMime = (photo as File).type;
    }
  }

  // Arquivo do regulamento: mesma lógica (trocar ou remover).
  if (String(formData.get("removeRulesFile") || "")) {
    data.rulesData = null;
    data.rulesMime = null;
    data.rulesName = null;
  } else {
    const arquivo = await lerArquivoRegulamento(formData);
    if (arquivo === "invalido") voltarErro("regulamento");
    if (arquivo && !(await temColunasArquivoRegulamento())) voltarErro("banco");
    if (arquivo && arquivo !== "invalido") {
      data.rulesData = arquivo.data;
      data.rulesMime = arquivo.mime;
      data.rulesName = arquivo.name;
    }
  }

  await prisma.tournament.update({ where: { id }, data, select: { id: true } });
  revalidarTorneios();
  redirect(`/admin/torneios/${id}?ok=editado`);
}

export async function toggleTournament(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  const t = await prisma.tournament.findUnique({ where: { id }, select: { open: true } });
  if (!t) return;
  await prisma.tournament.update({ where: { id }, data: { open: !t.open }, select: { id: true } });
  revalidarTorneios();
}

export async function deleteTournament(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.tournament.delete({ where: { id }, select: { id: true } });
  revalidarTorneios();
  redirect("/admin/torneios?ok=excluido");
}

// Pública: o atleta se inscreve num torneio interno (nome + WhatsApp).
export async function createTournamentSignup(formData: FormData) {
  const tournamentId = String(formData.get("tournamentId") || "");
  // Volta sempre para a página do próprio torneio (link compartilhável).
  let back = tournamentId ? `/torneios/${tournamentId}` : "/torneios";
  // honeypot anti-spam
  if (String(formData.get("website") || "")) {
    redirect(`${back}?ok=1`);
  }
  const name = String(formData.get("name") || "").trim().slice(0, 100);
  const phone = String(formData.get("phone") || "").trim().slice(0, 30);
  const note = String(formData.get("note") || "").trim().slice(0, 200);
  if (!tournamentId || !name || !phone) {
    redirect(`${back}?erro=dados`);
  }
  const comEmail = await temColunasEmail();
  const t = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      slug: true,
      title: true,
      open: true,
      questions: true,
      categories: true,
      signups: { select: { name: true, phone: true, ...(comEmail ? { email: true } : {}) } },
    },
  });
  // Prefere a URL bonita (slug) para o retorno.
  if (t?.slug) back = `/torneios/${t.slug}`;
  if (!t || !t.open) {
    redirect(`${back}?erro=fechado`);
  }
  // E-mail corporativo obrigatório (quando as colunas já existem no banco).
  const email = comEmail ? emailCorporativo(String(formData.get("email") || "")) : null;
  if (comEmail && !email) {
    redirect(`${back}?erro=email`);
  }
  if (!(await dentroDoLimite("inscricao-torneio", 100, 3600))) {
    redirect(`${back}?erro=limite`);
  }

  // Impede inscrição duplicada no mesmo torneio (mesmo nome, telefone ou e-mail).
  const normNome = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const soDigitos = (s: string) => s.replace(/\D/g, "");
  const nomeAlvo = normNome(name);
  const foneAlvo = soDigitos(phone);
  const inscritos: { name: string; phone: string; email?: string | null }[] = t.signups;
  const jaInscrito = inscritos.some(
    (s) =>
      normNome(s.name) === nomeAlvo ||
      (foneAlvo && soDigitos(s.phone) === foneAlvo) ||
      (email && s.email === email),
  );
  if (jaInscrito) {
    redirect(`${back}?erro=ja-inscrito`);
  }

  // Categoria (quando o torneio usa categorias: é obrigatória e precisa ser uma das definidas).
  const categoriasDef = (t.categories || "").split("\n").map((c) => c.trim()).filter(Boolean);
  let category: string | null = null;
  if (categoriasDef.length > 0) {
    const escolhida = String(formData.get("category") || "").trim();
    category = categoriasDef.find((c) => c === escolhida) ?? null;
    if (!category) {
      redirect(`${back}?erro=categoria`);
    }
  }

  // Respostas às perguntas extras do torneio (todas opcionais).
  const perguntas = (t.questions || "").split("\n").map((p) => p.trim()).filter(Boolean);
  const respostas: Record<string, string> = {};
  perguntas.forEach((pergunta, i) => {
    const resp = String(formData.get(`q_${i}`) || "").trim().slice(0, 200);
    if (resp) respostas[pergunta] = resp;
  });
  const answers = Object.keys(respostas).length > 0 ? JSON.stringify(respostas) : null;

  await prisma.tournamentSignup.create({
    data: { tournamentId, name, phone, ...(comEmail ? { email } : {}), category, note: note || null, answers },
  });
  // Avisa automações externas (n8n), se configurado. Roda DEPOIS da resposta
  // (after) e é best-effort: se o n8n estiver fora ou com URL errada, a
  // inscrição acontece normalmente mesmo assim.
  after(() =>
    notifyWebhook("torneio.inscricao", {
      torneio: t.title,
      slug: t.slug,
      nome: name,
      telefone: phone,
      email,
      categoria: category,
      observacao: note || null,
    }),
  );
  revalidatePath("/admin/torneios", "layout");
  redirect(`${back}?ok=1`);
}

export async function deleteTournamentSignup(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.tournamentSignup.delete({ where: { id } });
  revalidatePath("/admin/torneios", "layout");
}

// ===== Grade de treinos (recorrentes) =====

export async function createTraining(formData: FormData) {
  await requireUser();
  const modality = String(formData.get("modality") || "").trim().slice(0, 60);
  const weekday = Number(formData.get("weekday"));
  const time = String(formData.get("time") || "").trim().slice(0, 5);
  const location = String(formData.get("location") || "").trim().slice(0, 120);
  const notes = String(formData.get("notes") || "").trim().slice(0, 200);
  if (!modality || !time || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) return;
  await prisma.training.create({
    data: { modality, weekday, time, location: location || null, notes: notes || null },
  });
  revalidatePath("/treinos");
  revalidatePath("/admin/treinos");
}

export async function deleteTraining(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.training.delete({ where: { id } });
  revalidatePath("/treinos");
  revalidatePath("/admin/treinos");
}

// Inscrição pública num treino da grade (nome e WhatsApp obrigatórios).
export async function createTrainingSignup(formData: FormData) {
  // honeypot anti-spam
  if (String(formData.get("website") || "")) {
    redirect("/treinos?ok=1");
  }
  const trainingId = String(formData.get("trainingId") || "");
  const name = String(formData.get("name") || "").trim().slice(0, 100);
  const phone = String(formData.get("phone") || "").trim().slice(0, 30);
  if (!trainingId || !name || !phone) {
    redirect(`/treinos?erro=dados&t=${trainingId}`);
  }
  // E-mail corporativo obrigatório (quando as colunas já existem no banco).
  const comEmail = await temColunasEmail();
  const email = comEmail ? emailCorporativo(String(formData.get("email") || "")) : null;
  if (comEmail && !email) {
    redirect(`/treinos?erro=email&t=${trainingId}`);
  }
  const treino = await prisma.training.findUnique({
    where: { id: trainingId },
    select: {
      id: true,
      modality: true,
      weekday: true,
      time: true,
      signups: { select: { name: true, phone: true, ...(comEmail ? { email: true } : {}) } },
    },
  });
  if (!treino) {
    redirect("/treinos?erro=dados");
  }
  if (!(await dentroDoLimite("inscricao-treino", 100, 3600))) {
    redirect(`/treinos?erro=limite&t=${trainingId}`);
  }

  // Impede a mesma pessoa de entrar duas vezes no mesmo treino (nome, WhatsApp ou e-mail).
  const normNome = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const soDigitos = (s: string) => s.replace(/\D/g, "");
  const nomeAlvo = normNome(name);
  const foneAlvo = soDigitos(phone);
  const inscritos: { name: string; phone: string | null; email?: string | null }[] = treino.signups;
  const jaInscrito = inscritos.some(
    (s) =>
      normNome(s.name) === nomeAlvo ||
      (foneAlvo && s.phone && soDigitos(s.phone) === foneAlvo) ||
      (email && s.email === email),
  );
  if (jaInscrito) {
    redirect(`/treinos?erro=ja-inscrito&t=${trainingId}`);
  }

  await prisma.trainingSignup.create({
    data: { trainingId, name, phone, ...(comEmail ? { email } : {}) },
  });
  // Avisa automações externas (n8n), se configurado. Roda DEPOIS da resposta
  // (after) e é best-effort: nunca trava a inscrição.
  after(() =>
    notifyWebhook("treino.inscricao", {
      treino: treino.modality,
      diaSemana: treino.weekday,
      horario: treino.time,
      nome: name,
      telefone: phone,
      email,
    }),
  );
  revalidatePath("/treinos");
  revalidatePath("/admin/treinos");
  redirect(`/treinos?ok=${trainingId}`);
}

export async function deleteTrainingSignup(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.trainingSignup.delete({ where: { id } });
  revalidatePath("/treinos");
  revalidatePath("/admin/treinos");
}
