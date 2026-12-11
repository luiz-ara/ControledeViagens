-- Migração para adicionar coluna TimeoutMinutes à tabela Configurations
-- Esta migração adiciona o campo de timeout de logout automático

-- Adicionar coluna TimeoutMinutes se não existir
ALTER TABLE `Configurations` ADD COLUMN IF NOT EXISTS `TimeoutMinutes` int NULL;

-- Atualizar registros existentes com valor padrão (1 minuto)
UPDATE `Configurations` SET `TimeoutMinutes` = 1 WHERE `TimeoutMinutes` IS NULL;

-- Verificar se a coluna foi criada corretamente
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT 
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'Configurations' 
  AND COLUMN_NAME = 'TimeoutMinutes';
