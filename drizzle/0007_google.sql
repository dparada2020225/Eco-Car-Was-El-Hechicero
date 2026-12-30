CREATE TABLE `cuentas_google` (
	`usuario_id` integer PRIMARY KEY NOT NULL,
	`sub` text NOT NULL,
	`ligada_en` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cuentas_google_sub_unico` ON `cuentas_google` (`sub`);