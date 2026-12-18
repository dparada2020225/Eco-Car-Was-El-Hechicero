-- Semilla de EJEMPLO para Eco Car Wash El Hechicero (se aplica sola con las migraciones).
-- Los PRECIOS SON DE EJEMPLO (es_ejemplo = 1): el dueño los edita en Ajustes > Catálogo y precios.
-- precio_centavos: Q 35.00 = 3500
INSERT OR IGNORE INTO tipos_vehiculo (id, nombre, orden, activo) VALUES
  (1, 'Carro', 1, 1),
  (2, 'Camioneta', 2, 1),
  (3, 'Pick-up', 3, 1),
  (4, 'Moto', 4, 1);
--> statement-breakpoint
INSERT OR IGNORE INTO servicios (id, nombre, tipo, orden, activo) VALUES
  (1, 'Lavado sencillo', 'principal', 1, 1),
  (2, 'Lavado completo', 'principal', 2, 1),
  (3, 'Aspirado', 'extra', 3, 1),
  (4, 'Encerado', 'extra', 4, 1),
  (5, 'Lavado de motor', 'extra', 5, 1);
--> statement-breakpoint
INSERT OR IGNORE INTO precios (servicio_id, tipo_vehiculo_id, precio_centavos, es_ejemplo) VALUES
  (1, 1, 3500, 1), (1, 2, 4500, 1), (1, 3, 5000, 1), (1, 4, 2000, 1),
  (2, 1, 6000, 1), (2, 2, 7500, 1), (2, 3, 8000, 1), (2, 4, 3500, 1),
  (3, 1, 1500, 1), (3, 2, 2000, 1), (3, 3, 2000, 1),
  (4, 1, 4000, 1), (4, 2, 5000, 1), (4, 3, 5500, 1), (4, 4, 2500, 1),
  (5, 1, 5000, 1), (5, 2, 6000, 1), (5, 3, 6000, 1), (5, 4, 3000, 1);
