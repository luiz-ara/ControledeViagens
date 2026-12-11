-- Script para limpar dados de desenvolvimento antes de colocar em produção
-- MANTÉM: Users, Roles, Permissions, RolePermissions, RefreshTokens do admin
-- LIMPA: Todas as outras tabelas + RefreshTokens de outros usuários

-- Desabilitar verificações de foreign key temporariamente
SET FOREIGN_KEY_CHECKS = 0;

-- =============================================
-- TABELAS QUE SERÃO LIMPAS (dados de desenvolvimento)
-- =============================================

-- 1. Limpar logs de auditoria
TRUNCATE TABLE AuditLogs;

-- 2. Limpar viagens e gastos
TRUNCATE TABLE Travels;

-- 3. Limpar funcionários (mas manter usuários)
TRUNCATE TABLE Employees;

-- 4. Limpar veículos
TRUNCATE TABLE Vehicles;

-- 5. Limpar configurações do sistema
TRUNCATE TABLE Configurations;

-- 6. Limpar licenças de usuário
TRUNCATE TABLE UserLicenses;

-- 7. Limpar configurações de usuário
TRUNCATE TABLE UserSettings;

-- 8. Limpar tokens de refresh (exceto do super usuário)
-- Manter tokens do admin para não perder acesso
DELETE FROM RefreshTokens 
WHERE UserId NOT IN (
    SELECT Id FROM Users WHERE Email = 'luiz@admin.com'
);

-- 9. Limpar tabela de licenças (se existir)
-- TRUNCATE TABLE Licenses;

-- 10. Limpar gastos (se existir como tabela separada)
-- TRUNCATE TABLE Expenses;

-- =============================================
-- TABELAS QUE SERÃO MANTIDAS (estrutura do sistema)
-- =============================================
-- Users - MANTIDA (usuários do sistema)
-- Roles - MANTIDA (papéis/perfis)
-- Permissions - MANTIDA (permissões do sistema)
-- RolePermissions - MANTIDA (relação entre papéis e permissões)

-- Reabilitar verificações de foreign key
SET FOREIGN_KEY_CHECKS = 1;

-- =============================================
-- VERIFICAÇÃO FINAL
-- =============================================
-- Verificar se as tabelas foram limpas
SELECT 'AuditLogs' as Tabela, COUNT(*) as Registros FROM AuditLogs
UNION ALL
SELECT 'Travels', COUNT(*) FROM Travels
UNION ALL
SELECT 'Employees', COUNT(*) FROM Employees
UNION ALL
SELECT 'Vehicles', COUNT(*) FROM Vehicles
UNION ALL
SELECT 'Configurations', COUNT(*) FROM Configurations
UNION ALL
SELECT 'UserLicenses', COUNT(*) FROM UserLicenses
UNION ALL
SELECT 'UserSettings', COUNT(*) FROM UserSettings
UNION ALL
SELECT 'RefreshTokens', COUNT(*) FROM RefreshTokens;

-- Verificar tabelas mantidas
SELECT 'Users' as Tabela, COUNT(*) as Registros FROM Users
UNION ALL
SELECT 'Roles', COUNT(*) FROM Roles
UNION ALL
SELECT 'Permissions', COUNT(*) FROM Permissions
UNION ALL
SELECT 'RolePermissions', COUNT(*) FROM RolePermissions;

-- =============================================
-- INSTRUÇÕES PÓS-LIMPEZA
-- =============================================
-- Após executar este script:
-- 1. Verifique se todas as tabelas de dados foram limpas (devem mostrar 0 registros)
-- 2. Verifique se as tabelas de estrutura foram mantidas (devem mostrar os registros originais)
-- 3. Teste o login com um usuário admin existente
-- 4. Configure os dados iniciais de produção conforme necessário
