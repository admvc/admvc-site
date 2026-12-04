-- Inscrições: "Data a definir" (04/12/2026). Só ACRESCENTA uma coluna com valor por omissão.
ALTER TABLE "eventos_inscricao" ADD COLUMN "data_a_definir" BOOLEAN NOT NULL DEFAULT false;
