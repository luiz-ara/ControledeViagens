-- Verificar usuários existentes
SELECT u.Id, u.Username, u.Email, u.TenantId, r.Name as RoleName 
FROM Users u 
LEFT JOIN Roles r ON u.RoleId = r.Id 
WHERE u.Username LIKE '%gerente%' OR r.Name = 'manager';

-- Criar usuário gerente se não existir
INSERT IGNORE INTO Users (Username, Email, Password, RoleId, TenantId, CreatedAt, UpdatedAt) 
SELECT 'gerente', 'gerente@company.com', '$2a$11$your_bcrypt_hash_here', r.Id, '11111111-2222-3333-4444-555555555555', NOW(), NOW()
FROM Roles r 
WHERE r.Name = 'manager' 
AND NOT EXISTS (SELECT 1 FROM Users WHERE Email = 'gerente@company.com');

-- Verificar se existe role 'manager', se não criar
INSERT IGNORE INTO Roles (Name, Description, CreatedAt, UpdatedAt) 
VALUES ('manager', 'Gerente do sistema', NOW(), NOW());

-- Criar licença para o usuário gerente (válida por 10 anos)
INSERT IGNORE INTO UserLicenses (UserId, TenantId, LicenseKey, IsActive, CreatedAt, ExpiresAt, UpdatedAt)
SELECT u.Id, u.TenantId, CONCAT('MGR-', u.Id, '-', UNIX_TIMESTAMP()), true, NOW(), DATE_ADD(NOW(), INTERVAL 10 YEAR), NOW()
FROM Users u 
WHERE u.Email = 'gerente@company.com'
AND NOT EXISTS (SELECT 1 FROM UserLicenses ul WHERE ul.UserId = u.Id AND ul.IsActive = true);

-- Verificar resultado final
SELECT 
    u.Id, u.Username, u.Email, u.TenantId, 
    r.Name as RoleName,
    ul.LicenseKey, ul.IsActive as LicenseActive, ul.ExpiresAt
FROM Users u 
LEFT JOIN Roles r ON u.RoleId = r.Id 
LEFT JOIN UserLicenses ul ON u.Id = ul.UserId AND ul.IsActive = true
WHERE u.Email = 'gerente@company.com';
