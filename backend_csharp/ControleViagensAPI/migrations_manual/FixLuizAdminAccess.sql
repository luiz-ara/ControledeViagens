-- Garantir que luiz@admin.com tenha papel admin e permissões root
-- Executar este SQL para corrigir acesso do admin

-- 1. Verificar usuário luiz@admin.com
SELECT u.Id, u.Username, u.Email, u.RoleId, r.Name as RoleName
FROM Users u 
LEFT JOIN Roles r ON u.RoleId = r.Id 
WHERE u.Email = 'luiz@admin.com';

-- 2. Garantir que papel admin existe
INSERT IGNORE INTO Roles (Name, Description, CreatedAt, UpdatedAt) 
VALUES ('admin', 'Administrador do sistema', NOW(), NOW());

-- 3. Garantir que permissão root:access existe
INSERT IGNORE INTO Permissions (Name, Description, CreatedAt, UpdatedAt) 
VALUES ('root:access', 'Acesso total ao sistema (superusuário)', NOW(), NOW());

-- 4. Associar root:access ao papel admin
INSERT IGNORE INTO RolePermissions (RoleId, PermissionId)
SELECT r.Id, p.Id 
FROM Roles r, Permissions p 
WHERE r.Name = 'admin' AND p.Name = 'root:access';

-- 5. Atualizar luiz@admin.com para papel admin
UPDATE Users u
SET u.RoleId = (SELECT Id FROM Roles WHERE Name = 'admin' LIMIT 1)
WHERE u.Email = 'luiz@admin.com';

-- 6. Verificar resultado final
SELECT 
    u.Id, u.Username, u.Email, 
    r.Name as RoleName,
    GROUP_CONCAT(p.Name) as Permissions
FROM Users u 
LEFT JOIN Roles r ON u.RoleId = r.Id 
LEFT JOIN RolePermissions rp ON r.Id = rp.RoleId 
LEFT JOIN Permissions p ON rp.PermissionId = p.Id
WHERE u.Email = 'luiz@admin.com'
GROUP BY u.Id;
