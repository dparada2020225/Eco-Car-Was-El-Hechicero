CREATE TABLE `auditoria` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`usuario_id` integer,
	`accion` text NOT NULL,
	`entidad` text,
	`entidad_id` text,
	`detalle_json` text,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `auditoria_accion_idx` ON `auditoria` (`accion`,`creado_en`);--> statement-breakpoint
CREATE TABLE `cierres` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dia` text NOT NULL,
	`num_lavados` integer NOT NULL,
	`total_centavos` integer NOT NULL,
	`efectivo_centavos` integer NOT NULL,
	`tarjeta_centavos` integer NOT NULL,
	`transferencia_centavos` integer NOT NULL,
	`efectivo_contado_centavos` integer NOT NULL,
	`diferencia_centavos` integer NOT NULL,
	`por_lavador_json` text NOT NULL,
	`notas` text,
	`cerrado_por` integer NOT NULL,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer,
	FOREIGN KEY (`cerrado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cierres_dia_unico` ON `cierres` (`dia`);--> statement-breakpoint
CREATE TABLE `lavado_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lavado_id` integer NOT NULL,
	`servicio_id` integer,
	`nombre` text NOT NULL,
	`tipo` text NOT NULL,
	`precio_centavos` integer NOT NULL,
	FOREIGN KEY (`lavado_id`) REFERENCES `lavados`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`servicio_id`) REFERENCES `servicios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `lavado_items_lavado_idx` ON `lavado_items` (`lavado_id`);--> statement-breakpoint
CREATE TABLE `lavados` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`placa` text NOT NULL,
	`tipo_vehiculo_id` integer NOT NULL,
	`tipo_vehiculo_nombre` text NOT NULL,
	`lavador_id` integer,
	`registrado_por` integer NOT NULL,
	`estado` text DEFAULT 'en_espera' NOT NULL,
	`total_centavos` integer NOT NULL,
	`notas` text,
	`dia` text NOT NULL,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`lavando_en` integer,
	`listo_en` integer,
	`entregado_en` integer,
	`entregado_por` integer,
	`dia_cobro` text,
	`metodo_pago` text,
	`monto_recibido_centavos` integer,
	`vuelto_centavos` integer,
	`anulado` integer DEFAULT false NOT NULL,
	`anulado_motivo` text,
	`anulado_por` integer,
	`anulado_en` integer,
	`actualizado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`respaldado_en` integer,
	FOREIGN KEY (`tipo_vehiculo_id`) REFERENCES `tipos_vehiculo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lavador_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registrado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entregado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`anulado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `lavados_placa_idx` ON `lavados` (`placa`);--> statement-breakpoint
CREATE INDEX `lavados_respaldo_idx` ON `lavados` (`respaldado_en`);--> statement-breakpoint
CREATE INDEX `lavados_dia_idx` ON `lavados` (`dia`);--> statement-breakpoint
CREATE INDEX `lavados_dia_cobro_idx` ON `lavados` (`dia_cobro`);--> statement-breakpoint
CREATE INDEX `lavados_estado_idx` ON `lavados` (`estado`);--> statement-breakpoint
CREATE TABLE `precios` (
	`servicio_id` integer NOT NULL,
	`tipo_vehiculo_id` integer NOT NULL,
	`precio_centavos` integer NOT NULL,
	`es_ejemplo` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`servicio_id`, `tipo_vehiculo_id`),
	FOREIGN KEY (`servicio_id`) REFERENCES `servicios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tipo_vehiculo_id`) REFERENCES `tipos_vehiculo`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `respaldos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`origen` text NOT NULL,
	`usuario_id` integer,
	`iniciado_en` integer NOT NULL,
	`terminado_en` integer,
	`ok` integer DEFAULT false NOT NULL,
	`mensaje` text,
	`lavados` integer DEFAULT 0 NOT NULL,
	`items` integer DEFAULT 0 NOT NULL,
	`cierres` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `respaldos_ok_idx` ON `respaldos` (`ok`,`id`);--> statement-breakpoint
CREATE TABLE `servicios` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`tipo` text NOT NULL,
	`orden` integer DEFAULT 0 NOT NULL,
	`activo` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tipos_vehiculo` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`orden` integer DEFAULT 0 NOT NULL,
	`activo` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `usuarios` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`rol` text NOT NULL,
	`correo` text,
	`contrasena_hash` text,
	`pin_hash` text NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`intentos_fallidos` integer DEFAULT 0 NOT NULL,
	`bloqueado_hasta` integer,
	`creado_en` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuarios_correo_unico` ON `usuarios` (`correo`);