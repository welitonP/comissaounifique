-- Inscrição do Entre Empresas: categoria (masculino/feminino) de cada atleta.
-- Pode rodar no SQL Editor do Supabase ou no psql do servidor.
-- É seguro rodar mais de uma vez e não apaga nem altera dado nenhum.

ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "gender" TEXT;
