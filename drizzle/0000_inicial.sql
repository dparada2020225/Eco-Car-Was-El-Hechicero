CREATE TABLE `auditoria` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`usuario_id` integer,
	`accion` text NOT NULL,
	`entidad` text,
	`entidad_id` integer,
	`detalle` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `auditoria_fecha_idx` ON `auditoria` (`creado_en`);--> statement-breakpoint
CREATE TABLE `cierres` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dia_negocio` text NOT NULL,
	`cantidad_lavados` integer NOT NULL,
	`total_centavos` integer NOT NULL,
	`efectivo_centavos` integer NOT NULL,
	`tarjeta_centavos` integer NOT NULL,
	`transferencia_centavos` integer NOT NULL,
	`efectivo_contado_centavos` integer NOT NULL,
	`diferencia_centavos` integer NOT NULL,
	`por_lavador` text NOT NULL,
	`notas` text,
	`cerrado_por` integer NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`respaldado_en` text,
	FOREIGN KEY (`cerrado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cierres_dia_negocio_unique` ON `cierres` (`dia_negocio`);--> statement-breakpoint
CREATE TABLE `lavado_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lavado_id` integer NOT NULL,
	`servicio_id` integer,
	`nombre` text NOT NULL,
	`precio_centavos` integer NOT NULL,
	`es_extra` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`lavado_id`) REFERENCES `lavados`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`servicio_id`) REFERENCES `servicios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `lavado_items_lavado_idx` ON `lavado_items` (`lavado_id`);--> statement-breakpoint
CREATE TABLE `lavados` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`placa` text NOT NULL,
	`tipo_vehiculo_id` integer NOT NULL,
	`lavador_id` integer NOT NULL,
	`registrado_por` integer NOT NULL,
	`estado` text DEFAULT 'en_espera' NOT NULL,
	`total_centavos` integer NOT NULL,
	`metodo_pago` text,
	`pagado_con_centavos` integer,
	`vuelto_centavos` integer,
	`cobrado_por` integer,
	`dia_negocio` text NOT NULL,
	`dia_cobro` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`entregado_en` text,
	`notas` text,
	`anulado` integer DEFAULT false NOT NULL,
	`anulado_motivo` text,
	`anulado_por` integer,
	`anulado_en` text,
	`respaldado_en` text,
	FOREIGN KEY (`tipo_vehiculo_id`) REFERENCES `tipos_vehiculo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lavador_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registrado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cobrado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`anulado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `lavados_placa_idx` ON `lavados` (`placa`);--> statement-breakpoint
CREATE INDEX `lavados_dia_idx` ON `lavados` (`dia_negocio`);--> statement-breakpoint
CREATE INDEX `lavados_cobro_idx` ON `lavados` (`dia_cobro`);--> statement-breakpoint
CREATE INDEX `lavados_respaldo_idx` ON `lavados` (`respaldado_en`);--> statement-breakpoint
CREATE TABLE `precios` (
	`servicio_id` integer NOT NULL,
	`tipo_vehiculo_id` integer NOT NULL,
	`precio_centavos` integer NOT NULL,
	PRIMARY KEY(`servicio_id`, `tipo_vehiculo_id`),
	FOREIGN KEY (`servicio_id`) REFERENCES `servicios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tipo_vehiculo_id`) REFERENCES `tipos_vehiculo`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `respaldos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`origen` text NOT NULL,
	`iniciado_en` text NOT NULL,
	`terminado_en` text,
	`ok` integer DEFAULT false NOT NULL,
	`mensaje` text,
	`lavados` integer DEFAULT 0 NOT NULL,
	`detalles` integer DEFAULT 0 NOT NULL,
	`cierres` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `servicios` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`categoria` text DEFAULT 'principal' NOT NULL,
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
	`rol` text DEFAULT 'colaborador' NOT NULL,
	`correo` text,
	`password_hash` text,
	`pin_hash` text,
	`activo` integer DEFAULT true NOT NULL,
	`intentos_fallidos` integer DEFAULT 0 NOT NULL,
	`bloqueado_hasta` integer,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuarios_correo_idx` ON `usuarios` (`correo`);