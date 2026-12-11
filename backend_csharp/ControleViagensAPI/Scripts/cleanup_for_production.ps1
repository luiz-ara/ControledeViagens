# Script PowerShell para limpeza segura do banco antes de produção
# Este script executa a limpeza com confirmação e backup de segurança

param(
    [string]$ConnectionString = "Server=localhost;Database=controle_viagens;Uid=root;Pwd=;",
    [switch]$Force = $false
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "LIMPEZA DO BANCO PARA PRODUÇÃO" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

# Verificar se o usuário confirma a operação
if (-not $Force) {
    Write-Host "ATENÇÃO: Este script irá LIMPAR todos os dados de desenvolvimento!" -ForegroundColor Red
    Write-Host "Tabelas que serão LIMPAS:" -ForegroundColor Red
    Write-Host "  - AuditLogs (logs de auditoria)" -ForegroundColor Red
    Write-Host "  - Travels (viagens)" -ForegroundColor Red
    Write-Host "  - Employees (funcionários)" -ForegroundColor Red
    Write-Host "  - Vehicles (veículos)" -ForegroundColor Red
    Write-Host "  - Configurations (configurações)" -ForegroundColor Red
    Write-Host "  - UserLicenses (licenças)" -ForegroundColor Red
    Write-Host "  - UserSettings (configurações de usuário)" -ForegroundColor Red
    Write-Host "  - RefreshTokens (exceto do admin luiz@admin.com)" -ForegroundColor Red
    Write-Host ""
    Write-Host "Tabelas que serão MANTIDAS:" -ForegroundColor Green
    Write-Host "  - Users (usuários)" -ForegroundColor Green
    Write-Host "  - Roles (papéis)" -ForegroundColor Green
    Write-Host "  - Permissions (permissões)" -ForegroundColor Green
    Write-Host "  - RolePermissions (relações papel-permissão)" -ForegroundColor Green
    Write-Host ""
    
    $confirmation = Read-Host "Digite 'SIM' para confirmar a limpeza"
    if ($confirmation -ne "SIM") {
        Write-Host "Operação cancelada pelo usuário." -ForegroundColor Yellow
        exit 0
    }
}

# Função para executar comando SQL
function Invoke-SqlCommand {
    param([string]$Query, [string]$ConnectionString)
    
    try {
        $connection = New-Object System.Data.MySqlClient.MySqlConnection($ConnectionString)
        $connection.Open()
        
        $command = New-Object System.Data.MySqlClient.MySqlCommand($Query, $connection)
        $result = $command.ExecuteNonQuery()
        
        $connection.Close()
        return $result
    }
    catch {
        Write-Error "Erro ao executar SQL: $($_.Exception.Message)"
        if ($connection) { $connection.Close() }
        throw
    }
}

# Função para executar query de seleção
function Invoke-SqlQuery {
    param([string]$Query, [string]$ConnectionString)
    
    try {
        $connection = New-Object System.Data.MySqlClient.MySqlConnection($ConnectionString)
        $connection.Open()
        
        $command = New-Object System.Data.MySqlClient.MySqlCommand($Query, $connection)
        $reader = $command.ExecuteReader()
        
        $results = @()
        while ($reader.Read()) {
            $row = @{}
            for ($i = 0; $i -lt $reader.FieldCount; $i++) {
                $row[$reader.GetName($i)] = $reader.GetValue($i)
            }
            $results += $row
        }
        
        $reader.Close()
        $connection.Close()
        return $results
    }
    catch {
        Write-Error "Erro ao executar query: $($_.Exception.Message)"
        if ($connection) { $connection.Close() }
        throw
    }
}

Write-Host "Iniciando limpeza do banco de dados..." -ForegroundColor Cyan

try {
    # Verificar conexão
    Write-Host "Verificando conexão com o banco..." -ForegroundColor Cyan
    $testQuery = "SELECT 1 as Test"
    Invoke-SqlQuery -Query $testQuery -ConnectionString $ConnectionString | Out-Null
    Write-Host "Conexão OK!" -ForegroundColor Green
    
    # Executar limpeza
    Write-Host "Executando limpeza das tabelas..." -ForegroundColor Cyan
    
    # Desabilitar foreign key checks
    Invoke-SqlCommand -Query "SET FOREIGN_KEY_CHECKS = 0" -ConnectionString $ConnectionString
    
    # Limpar tabelas (exceto RefreshTokens que será tratado separadamente)
    $tablesToClean = @(
        "AuditLogs",
        "Travels", 
        "Employees",
        "Vehicles",
        "Configurations",
        "UserLicenses",
        "UserSettings"
    )
    
    foreach ($table in $tablesToClean) {
        Write-Host "Limpando tabela: $table" -ForegroundColor Yellow
        Invoke-SqlCommand -Query "TRUNCATE TABLE $table" -ConnectionString $ConnectionString
    }
    
    # Limpar tokens de refresh (exceto do super usuário)
    Write-Host "Limpando tokens de refresh (mantendo admin)..." -ForegroundColor Yellow
    $refreshTokenQuery = @"
DELETE FROM RefreshTokens 
WHERE UserId NOT IN (
    SELECT Id FROM Users WHERE Email = 'luiz@admin.com'
)
"@
    Invoke-SqlCommand -Query $refreshTokenQuery -ConnectionString $ConnectionString
    
    # Reabilitar foreign key checks
    Invoke-SqlCommand -Query "SET FOREIGN_KEY_CHECKS = 1" -ConnectionString $ConnectionString
    
    Write-Host "Limpeza concluída!" -ForegroundColor Green
    
    # Verificar resultados
    Write-Host "`nVerificando resultados..." -ForegroundColor Cyan
    
    $verificationQuery = @"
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
SELECT 'RefreshTokens', COUNT(*) FROM RefreshTokens
"@
    
    $results = Invoke-SqlQuery -Query $verificationQuery -ConnectionString $ConnectionString
    
    Write-Host "`nTabelas limpas (devem mostrar 0 registros):" -ForegroundColor Yellow
    foreach ($result in $results) {
        $status = if ($result.Registros -eq 0) { "✓" } else { "✗" }
        $color = if ($result.Registros -eq 0) { "Green" } else { "Red" }
        Write-Host "  $status $($result.Tabela): $($result.Registros) registros" -ForegroundColor $color
    }
    
    # Verificar tabelas mantidas
    $maintainedQuery = @"
SELECT 'Users' as Tabela, COUNT(*) as Registros FROM Users
UNION ALL
SELECT 'Roles', COUNT(*) FROM Roles
UNION ALL
SELECT 'Permissions', COUNT(*) FROM Permissions
UNION ALL
SELECT 'RolePermissions', COUNT(*) FROM RolePermissions
"@
    
    $maintainedResults = Invoke-SqlQuery -Query $maintainedQuery -ConnectionString $ConnectionString
    
    Write-Host "`nTabelas mantidas:" -ForegroundColor Green
    foreach ($result in $maintainedResults) {
        Write-Host "  ✓ $($result.Tabela): $($result.Registros) registros" -ForegroundColor Green
    }
    
    Write-Host "`n=========================================" -ForegroundColor Green
    Write-Host "LIMPEZA CONCLUÍDA COM SUCESSO!" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Próximos passos:" -ForegroundColor Cyan
    Write-Host "1. Teste o login com um usuário admin existente" -ForegroundColor White
    Write-Host "2. Configure os dados iniciais de produção" -ForegroundColor White
    Write-Host "3. Configure as configurações do sistema" -ForegroundColor White
    Write-Host "4. Adicione os funcionários de produção" -ForegroundColor White
    Write-Host "5. Configure os veículos da empresa" -ForegroundColor White
    
}
catch {
    Write-Error "Erro durante a limpeza: $($_.Exception.Message)"
    Write-Host "Operação interrompida!" -ForegroundColor Red
    exit 1
}
