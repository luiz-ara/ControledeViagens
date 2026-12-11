-- Manual migration for Multi-Tenant artifacts (MySQL 8+)
-- Set the tenant id to assign for existing rows (change to your real GUID)
SET @TENANT = '00000000-0000-0000-0000-000000000000';

-- Users: TenantId + LogoUrl
ALTER TABLE `Users`
  ADD COLUMN IF NOT EXISTS `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci AFTER `Id`,
  ADD COLUMN IF NOT EXISTS `LogoUrl` VARCHAR(255) NULL AFTER `Email`;
UPDATE `Users` SET `TenantId` = IFNULL(`TenantId`, @TENANT);
CREATE INDEX IF NOT EXISTS `IX_Users_TenantId` ON `Users` (`TenantId`);

-- Employees (optional TenantId via join Users)
-- ALTER TABLE `Employees` ADD COLUMN IF NOT EXISTS `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci AFTER `Id`;
-- UPDATE `Employees` e JOIN `Users` u ON u.`Id` = e.`UserId` SET e.`TenantId` = u.`TenantId`;
-- CREATE INDEX IF NOT EXISTS `IX_Employees_TenantId` ON `Employees` (`TenantId`);

-- Travels (optional)
-- ALTER TABLE `Travels` ADD COLUMN IF NOT EXISTS `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci AFTER `Id`;
-- UPDATE `Travels` t JOIN `Employees` e ON e.`Id` = t.`EmployeeId` JOIN `Users` u ON u.`Id` = e.`UserId` SET t.`TenantId` = u.`TenantId`;
-- CREATE INDEX IF NOT EXISTS `IX_Travels_TenantId` ON `Travels` (`TenantId`);

-- Expenses: ensure TenantId
ALTER TABLE `Expenses`
  ADD COLUMN IF NOT EXISTS `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci AFTER `Id`;
UPDATE `Expenses` SET `TenantId` = IFNULL(`TenantId`, @TENANT);
CREATE INDEX IF NOT EXISTS `IX_Expenses_TenantId` ON `Expenses` (`TenantId`);

-- Licenses (tenant-wide)
CREATE TABLE IF NOT EXISTS `Licenses` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `LicenseKey` LONGTEXT NOT NULL,
  `ExpirationDate` DATETIME(6) NOT NULL,
  `MaxUsers` INT NULL,
  `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
  `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci,
  `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`)
) CHARACTER SET = utf8mb4;
CREATE INDEX IF NOT EXISTS `IX_Licenses_TenantId` ON `Licenses` (`TenantId`);

-- RefreshTokens (user + tenant)
CREATE TABLE IF NOT EXISTS `RefreshTokens` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `Token` LONGTEXT NOT NULL,
  `ExpiresAt` DATETIME(6) NOT NULL,
  `Revoked` TINYINT(1) NOT NULL DEFAULT 0,
  `UserId` INT NOT NULL,
  `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci,
  `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  INDEX `IX_RefreshTokens_UserId` (`UserId`),
  CONSTRAINT `FK_RefreshTokens_Users_UserId` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
) CHARACTER SET = utf8mb4;
CREATE INDEX IF NOT EXISTS `IX_RefreshTokens_TenantId` ON `RefreshTokens` (`TenantId`);

-- UserLicenses (per-user licensing)
CREATE TABLE IF NOT EXISTS `UserLicenses` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `GuidId` CHAR(36) NOT NULL COLLATE ascii_general_ci,
  `UserId` INT NOT NULL,
  `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci,
  `LicenseKey` LONGTEXT NOT NULL,
  `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
  `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ExpiresAt` DATETIME(6) NOT NULL,
  `UpdatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  INDEX `IX_UserLicenses_UserId` (`UserId`),
  INDEX `IX_UserLicenses_TenantId` (`TenantId`),
  CONSTRAINT `FK_UserLicenses_Users_UserId` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
) CHARACTER SET = utf8mb4;

       -- Tabela UserSettings (configurações por usuário)
       CREATE TABLE IF NOT EXISTS `UserSettings` (
         `Id` INT NOT NULL AUTO_INCREMENT,
         `UserId` INT NOT NULL,
         `TenantId` CHAR(36) NOT NULL COLLATE ascii_general_ci,
         `ThemeColor` VARCHAR(32) NULL,
         `SecondaryColor` VARCHAR(32) NULL,
         `CompanyName` VARCHAR(255) NULL,
         `CompanyTaxId` VARCHAR(32) NULL,
         `CompanyAddress` VARCHAR(255) NULL,
         `CompanyPhone` VARCHAR(32) NULL,
         `CompanyEmail` VARCHAR(128) NULL,
         `BannerUrl` VARCHAR(255) NULL,
         `CompanyLogoUrl` VARCHAR(255) NULL,
         `ReportLogoUrl` VARCHAR(255) NULL,
         `ReportTitle` VARCHAR(255) NULL,
         `DocumentTypesJson` LONGTEXT NULL,
         `ExtraConfigJson` LONGTEXT NULL,
         `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
         `UpdatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
         PRIMARY KEY (`Id`),
         INDEX `IX_UserSettings_TenantId` (`TenantId`),
         INDEX `IX_UserSettings_UserId` (`UserId`),
         CONSTRAINT `FK_UserSettings_Users_UserId` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
       ) CHARACTER SET = utf8mb4;

-- Done
