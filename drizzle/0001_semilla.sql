-- Semilla de EJEMPLO. Los precios son inventados y se editan desde Ajustes.
INSERT INTO tipos_vehiculo (id, nombre, orden) VALUES
  (1, 'Carro', 1),
  (2, 'Camioneta', 2),
  (3, 'Pick-up', 3),
  (4, 'Moto', 4);
--> statement-breakpoint
INSERT INTO servicios (id, nombre, categoria, orden) VALUES
  (1, 'Lavado sencillo', 'principal', 1),
  (2, 'Lavado completo', 'principal', 2),
  (3, 'Aspirado', 'extra', 3),
  (4, 'Encerado', 'extra', 4),
  (5, 'Lavado de motor', 'extra', 5);
--> statement-breakpoint
-- precio_centavos: 3500 = Q 35.00 (precios de ejemplo, editables)
INSERT INTO precios (servicio_id, tipo_vehiculo_id, precio_centavos) VALUES
  (1, 1, 3500), (1, 2, 4500), (1, 3, 5000), (1, 4, 2000),
  (2, 1, 6000), (2, 2, 7500), (2, 3, 8500), (2, 4, 3000),
  (3, 1, 1500), (3, 2, 2000), (3, 3, 2000),
  (4, 1, 4000), (4, 2, 5000), (4, 3, 5500), (4, 4, 2500),
  (5, 1, 3500), (5, 2, 4000), (5, 3, 4500), (5, 4, 2000);
