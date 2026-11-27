-- Entre Empresas:
--  1) sexo (masculino/feminino) de quem se inscreve e de cada atleta do
--     elenco, para montar as equipes e filtrar;
--  2) histórico do elenco por temporada (quem jogou em cada ano).
-- Pode rodar no SQL Editor do Supabase ou no psql do servidor.
-- É seguro rodar mais de uma vez e não apaga dado nenhum.

ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "gender" TEXT;
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "gender" TEXT;

-- Preenche o sexo de quem já está no elenco, só onde dá para saber com
-- certeza: pela categoria escrita na modalidade ("Futsal Feminino") ou pelo
-- rótulo que a aprovação colocava na Posição/Info. Os demais ficam em branco
-- e a comissão ajusta na tela.
UPDATE "Registration" r SET "gender" = 'feminino'
FROM "Modality" m
WHERE r."modalityId" = m.id AND r."gender" IS NULL
  AND (m.name ~* '\m(feminin[oa]s?|fem)\M' OR r.responsible ~* '^\s*feminino\M')
  AND m.name !~* '\m(masculin[oa]s?|masc|mist[oa]s?)\M';

UPDATE "Registration" r SET "gender" = 'masculino'
FROM "Modality" m
WHERE r."modalityId" = m.id AND r."gender" IS NULL
  AND (m.name ~* '\m(masculin[oa]s?|masc)\M' OR r.responsible ~* '^\s*masculino\M')
  AND m.name !~* '\m(feminin[oa]s?|fem|mist[oa]s?)\M';

-- Misto: só pelo rótulo da aprovação.
UPDATE "Registration" SET "gender" = lower(substring(responsible from '^\s*(Masculino|Feminino)'))
WHERE "gender" IS NULL AND responsible ~* '^\s*(masculino|feminino)\M';

-- Histórico do elenco por temporada.
CREATE TABLE IF NOT EXISTS "AthleteHistory" (
  "id"           TEXT PRIMARY KEY,
  "season"       INTEGER NOT NULL,
  "name"         TEXT NOT NULL,
  "gender"       TEXT,
  "modalityName" TEXT NOT NULL,
  "info"         TEXT,
  "contact"      TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "AthleteHistory_season_idx" ON "AthleteHistory" ("season");
