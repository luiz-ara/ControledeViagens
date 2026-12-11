CREATE TABLE IF NOT EXISTS `AuditLogs` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `TenantId` char(36) NOT NULL,
  `UserId` int NULL,
  `Username` varchar(150) NULL,
  `Action` varchar(50) NOT NULL,
  `TableName` varchar(128) NOT NULL,
  `RecordId` varchar(64) NULL,
  `ChangesJson` longtext NULL,
  `IpAddress` varchar(64) NULL,
  `UserAgent` varchar(512) NULL,
  `CreatedAt` datetime NOT NULL,
  PRIMARY KEY (`Id`),
  INDEX `IX_AuditLogs_TenantId_CreatedAt` (`TenantId`, `CreatedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

