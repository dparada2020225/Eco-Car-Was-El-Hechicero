CREATE TABLE `limites` (
	`clave` text PRIMARY KEY NOT NULL,
	`veces` integer NOT NULL,
	`hasta` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `segundo_factor` (
	`usuario_id` integer PRIMARY KEY NOT NULL,
	`secreto_cifrado` text NOT NULL,
	`confirmado` integer DEFAULT false NOT NULL,
	`ultimo_paso` integer DEFAULT 0 NOT NULL,
	`respaldos_json` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
