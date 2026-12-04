-- Artes livres do Estúdio de artes (Mídia). 04/12/2026. Só ACRESCENTA: uma tabela nova, sem relações.

-- CreateTable
CREATE TABLE "artes" (
    "id" TEXT NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "evento_id" INTEGER,
    "dados" JSONB NOT NULL,
    "receita" JSONB NOT NULL,
    "criado_por" INTEGER,
    "atualizado_por" INTEGER,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "artes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "artes_tenant_id_tipo_idx" ON "artes"("tenant_id", "tipo");
