-- Migração manual: campo Observações em viagens
-- Não apaga dados. Copia textos longos do destino para observações quando aplicável.

ALTER TABLE `Travels` ADD COLUMN IF NOT EXISTS `Observations` varchar(2000) NULL;

UPDATE `Travels`
SET `Observations` = `Destination`
WHERE (`Observations` IS NULL OR TRIM(`Observations`) = '')
  AND (
    CHAR_LENGTH(`Destination`) > 45
    OR LOWER(`Destination`) LIKE '%entrega%'
    OR LOWER(`Destination`) LIKE '%retirada%'
    OR LOWER(`Destination`) LIKE '% e %'
    OR `Destination` LIKE '%,%'
  );
