-- Migração para adicionar TenantId à tabela Travels
-- Esta migração adiciona a coluna TenantId e outras colunas do BaseEntity à tabela Travels

-- Adicionar coluna TenantId
ALTER TABLE `Travels` ADD COLUMN IF NOT EXISTS `TenantId` char(36) NOT NULL DEFAULT '11111111-2222-3333-4444-555555555555';

-- Adicionar coluna CreatedAt se não existir
ALTER TABLE `Travels` ADD COLUMN IF NOT EXISTS `CreatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6);

-- Adicionar coluna UpdatedAt se não existir  
ALTER TABLE `Travels` ADD COLUMN IF NOT EXISTS `UpdatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6);

-- Criar índice para TenantId
CREATE INDEX IF NOT EXISTS `IX_Travels_TenantId` ON `Travels` (`TenantId`);

-- Atualizar registros existentes com TenantId padrão
UPDATE `Travels` SET `TenantId` = '11111111-2222-3333-4444-555555555555' WHERE `TenantId` IS NULL OR `TenantId` = '';

-- Adicionar constraint de foreign key para TenantId (opcional, se necessário)
-- ALTER TABLE `Travels` ADD CONSTRAINT `FK_Travels_TenantId` FOREIGN KEY (`TenantId`) REFERENCES `Tenants` (`Id`) ON DELETE CASCADE;
