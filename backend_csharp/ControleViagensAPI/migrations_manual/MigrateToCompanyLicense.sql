-- Migração: licença por empresa (tenant) em vez de por usuário
-- Execute após backup. Ajuste @TENANT conforme necessário.

SET @TENANT = (SELECT TenantId FROM Users LIMIT 1);

-- Cria licença da empresa a partir da licença de usuário mais recente (se existir)
INSERT INTO Licenses (LicenseKey, ExpirationDate, MaxUsers, IsActive, TenantId, CreatedAt, UpdatedAt)
SELECT
  CONCAT('MIGRATED-', ul.TenantId),
  MAX(ul.ExpiresAt),
  GREATEST(COUNT(DISTINCT u.Id), 10),
  1,
  ul.TenantId,
  UTC_TIMESTAMP(),
  UTC_TIMESTAMP()
FROM UserLicenses ul
INNER JOIN Users u ON u.TenantId = ul.TenantId
WHERE ul.TenantId = @TENANT
  AND ul.IsActive = 1
  AND ul.ExpiresAt > UTC_TIMESTAMP()
  AND NOT EXISTS (SELECT 1 FROM Licenses l WHERE l.TenantId = ul.TenantId AND l.IsActive = 1)
GROUP BY ul.TenantId;

-- Se não houver UserLicense, cria licença padrão de 10 usuários / 1 ano
INSERT INTO Licenses (LicenseKey, ExpirationDate, MaxUsers, IsActive, TenantId, CreatedAt, UpdatedAt)
SELECT
  CONCAT('DEFAULT-', @TENANT),
  DATE_ADD(UTC_TIMESTAMP(), INTERVAL 365 DAY),
  10,
  1,
  @TENANT,
  UTC_TIMESTAMP(),
  UTC_TIMESTAMP()
WHERE @TENANT IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM Licenses l WHERE l.TenantId = @TENANT);
