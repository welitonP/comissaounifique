-- Entre Empresas: tamanho de camisa e de short de cada atleta (para o pedido
-- de uniformes). Pode rodar no SQL Editor do Supabase ou no psql do servidor.
-- É seguro rodar mais de uma vez e não apaga dado nenhum.

ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "shirtSize" TEXT;
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "shortsSize" TEXT;
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "shirtSize" TEXT;
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "shortsSize" TEXT;
