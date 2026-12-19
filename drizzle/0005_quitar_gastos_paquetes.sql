-- Se quitan los módulos Gastos y Paquetes. Los lavados que usaron un paquete quedan como descuento con su nota.
UPDATE `lavados` SET `descuento_tipo` = 'descuento', `descuento_motivo` = 'Pagado con paquete (módulo quitado)' WHERE `descuento_tipo` = 'paquete';--> statement-breakpoint
DELETE FROM `modulos` WHERE `clave` IN ('gastos', 'paquetes');--> statement-breakpoint
DROP TABLE `paquetes_vendidos`;--> statement-breakpoint
DROP TABLE `paquetes`;--> statement-breakpoint
DROP TABLE `gastos`;--> statement-breakpoint
ALTER TABLE `cierres` DROP COLUMN `gastos_centavos`;--> statement-breakpoint
ALTER TABLE `cierres` DROP COLUMN `gastos_efectivo_centavos`;--> statement-breakpoint
ALTER TABLE `lavados` DROP COLUMN `paquete_vendido_id`;
