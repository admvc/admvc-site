-- Roteiros dos eventos (ex.: cantata de Natal): blocos editáveis por várias pessoas, com histórico. 3 de dezembro de 2026.
-- SÓ ACRESCENTA: 3 tabelas novas. Nada do que existe muda.
-- CreateTable
CREATE TABLE "roteiros" (
    "id" TEXT NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "evento_id" INTEGER,
    "titulo" TEXT NOT NULL,
    "editores" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "criado_por" INTEGER,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roteiros_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roteiro_blocos" (
    "id" TEXT NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "roteiro_id" TEXT NOT NULL,
    "ordem" DOUBLE PRECISION NOT NULL,
    "tipo" TEXT NOT NULL,
    "rotulo" TEXT,
    "texto" TEXT NOT NULL DEFAULT '',
    "link" TEXT,
    "tempos" TEXT,
    "estado" TEXT,
    "versao" INTEGER NOT NULL DEFAULT 1,
    "apagado" BOOLEAN NOT NULL DEFAULT false,
    "editando_por" INTEGER,
    "editando_desde" TIMESTAMP(3),
    "atualizado_por" INTEGER,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roteiro_blocos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roteiro_historico" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "roteiro_id" TEXT NOT NULL,
    "bloco_id" TEXT NOT NULL,
    "membro_id" INTEGER,
    "acao" TEXT NOT NULL,
    "antes" JSONB,
    "depois" JSONB,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roteiro_historico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "roteiros_tenant_id_idx" ON "roteiros"("tenant_id");

-- CreateIndex
CREATE INDEX "roteiro_blocos_tenant_id_roteiro_id_idx" ON "roteiro_blocos"("tenant_id", "roteiro_id");

-- CreateIndex
CREATE INDEX "roteiro_historico_tenant_id_roteiro_id_criado_em_idx" ON "roteiro_historico"("tenant_id", "roteiro_id", "criado_em");

-- AddForeignKey
ALTER TABLE "roteiro_blocos" ADD CONSTRAINT "roteiro_blocos_roteiro_id_fkey" FOREIGN KEY ("roteiro_id") REFERENCES "roteiros"("id") ON DELETE CASCADE ON UPDATE CASCADE;

