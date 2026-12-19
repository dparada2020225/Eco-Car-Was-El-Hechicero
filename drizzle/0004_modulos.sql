CREATE TABLE `ajustes` (
	`clave` text PRIMARY KEY NOT NULL,
	`valor` text NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `citas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dia` text NOT NULL,
	`hora` text NOT NULL,
	`nombre` text NOT NULL,
	`telefono` text,
	`placa` text,
	`cliente_id` integer,
	`servicio` text,
	`notas` text,
	`estado` text DEFAULT 'pendiente' NOT NULL,
	`lavado_id` integer,
	`creado_por` integer NOT NULL,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer,
	FOREIGN KEY (`creado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `citas_dia_idx` ON `citas` (`dia`);--> statement-breakpoint
CREATE TABLE `clientes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`telefono` text,
	`notas` text,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer
);
--> statement-breakpoint
CREATE TABLE `clientes_placas` (
	`placa` text PRIMARY KEY NOT NULL,
	`cliente_id` integer NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `clientes_placas_cliente_idx` ON `clientes_placas` (`cliente_id`);--> statement-breakpoint
CREATE TABLE `gastos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dia` text NOT NULL,
	`categoria` text NOT NULL,
	`descripcion` text NOT NULL,
	`monto_centavos` integer NOT NULL,
	`metodo_pago` text NOT NULL,
	`usuario_id` integer NOT NULL,
	`inventario_movimiento_id` integer,
	`anulado` integer DEFAULT false NOT NULL,
	`anulado_motivo` text,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `gastos_dia_idx` ON `gastos` (`dia`);--> statement-breakpoint
CREATE TABLE `inventario_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tipo` text NOT NULL,
	`nombre` text NOT NULL,
	`categoria` text,
	`unidad` text DEFAULT 'unidad' NOT NULL,
	`cantidad_milesimas` integer DEFAULT 0 NOT NULL,
	`minimo_milesimas` integer,
	`costo_centavos` integer,
	`estado` text,
	`ubicacion` text,
	`fecha_compra` text,
	`notas` text,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer
);
--> statement-breakpoint
CREATE TABLE `inventario_movimientos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`tipo` text NOT NULL,
	`cambio_milesimas` integer NOT NULL,
	`quedan_milesimas` integer NOT NULL,
	`costo_centavos` integer,
	`nota` text,
	`usuario_id` integer NOT NULL,
	`dia` text NOT NULL,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer,
	FOREIGN KEY (`item_id`) REFERENCES `inventario_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `inv_mov_item_idx` ON `inventario_movimientos` (`item_id`);--> statement-breakpoint
CREATE TABLE `modulos` (
	`clave` text PRIMARY KEY NOT NULL,
	`activo` integer NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_por` integer,
	FOREIGN KEY (`actualizado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `paquetes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`servicio_id` integer NOT NULL,
	`tipo_vehiculo_id` integer,
	`usos` integer NOT NULL,
	`precio_centavos` integer NOT NULL,
	`vigencia_dias` integer NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer,
	FOREIGN KEY (`servicio_id`) REFERENCES `servicios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tipo_vehiculo_id`) REFERENCES `tipos_vehiculo`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `paquetes_vendidos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`paquete_id` integer NOT NULL,
	`cliente_id` integer NOT NULL,
	`nombre` text NOT NULL,
	`servicio_id` integer NOT NULL,
	`tipo_vehiculo_id` integer,
	`usos_total` integer NOT NULL,
	`usos_restantes` integer NOT NULL,
	`precio_centavos` integer NOT NULL,
	`metodo_pago` text NOT NULL,
	`dia` text NOT NULL,
	`vence_dia` text NOT NULL,
	`vendido_por` integer NOT NULL,
	`anulado` integer DEFAULT false NOT NULL,
	`anulado_motivo` text,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer,
	FOREIGN KEY (`paquete_id`) REFERENCES `paquetes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`vendido_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `paq_vend_cliente_idx` ON `paquetes_vendidos` (`cliente_id`);--> statement-breakpoint
CREATE INDEX `paq_vend_dia_idx` ON `paquetes_vendidos` (`dia`);--> statement-breakpoint
ALTER TABLE `cierres` ADD `gastos_centavos` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `cierres` ADD `gastos_efectivo_centavos` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `cierres` ADD `descuentos_centavos` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `lavados` ADD `descuento_centavos` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `lavados` ADD `descuento_tipo` text;--> statement-breakpoint
ALTER TABLE `lavados` ADD `descuento_motivo` text;--> statement-breakpoint
ALTER TABLE `lavados` ADD `paquete_vendido_id` integer;--> statement-breakpoint
ALTER TABLE `lavados` ADD `anticipo_centavos` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `lavados` ADD `anticipo_metodo` text;--> statement-breakpoint
ALTER TABLE `lavados` ADD `anticipo_dia` text;--> statement-breakpoint
ALTER TABLE `lavados` ADD `anticipo_en` integer;--> statement-breakpoint
ALTER TABLE `lavados` ADD `anticipo_por` integer REFERENCES usuarios(id);--> statement-breakpoint
ALTER TABLE `lavados` ADD `cliente_id` integer;--> statement-breakpoint
ALTER TABLE `lavados` ADD `cita_id` integer;--> statement-breakpoint
CREATE INDEX `lavados_anticipo_dia_idx` ON `lavados` (`anticipo_dia`);--> statement-breakpoint
CREATE INDEX `lavados_cliente_idx` ON `lavados` (`cliente_id`);--> statement-breakpoint
ALTER TABLE `usuarios` ADD `superadmin` integer DEFAULT false NOT NULL;