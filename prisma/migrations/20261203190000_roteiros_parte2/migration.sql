-- Roteiros, parte 2: duração, notas por equipa, responsável, quem só vê e modo ao vivo. 3 de dezembro de 2026.
-- SÓ ACRESCENTA: colunas opcionais (ou com valor por omissão) nas tabelas dos roteiros. Nada do que existe muda.
-- AlterTable
ALTER TABLE "roteiros" ADD COLUMN     "ao_vivo_bloco_desde" TIMESTAMP(3),
ADD COLUMN     "ao_vivo_bloco_id" TEXT,
ADD COLUMN     "ao_vivo_inicio" TIMESTAMP(3),
ADD COLUMN     "ao_vivo_por" INTEGER,
ADD COLUMN     "ao_vivo_registo" JSONB,
ADD COLUMN     "inicio_previsto" TEXT,
ADD COLUMN     "leitores" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "roteiro_blocos" ADD COLUMN     "duracao_seg" INTEGER,
ADD COLUMN     "notas" JSONB,
ADD COLUMN     "responsavel_id" INTEGER;

