# Diseño de la app (El Hechicero)

Reglas para que cualquier cambio futuro se vea y se sienta igual. Salen de las skills de diseño
Impeccable (modo "Operate": herramienta de trabajo), Taste Skill y las de Emil Kowalski.

## Identidad

- Colores solo en `src/client/estilos.css` (`@theme`): **primario** azul del sombrero, **secundario** carbón del escudo.
  Ámbar = en espera, agua = lavando, verde = listo, carbón = entregado. El color marca estado o acción principal, nunca decoración.
- Letra única: Nunito. Montos siempre con `tabular` (los números no bailan al cambiar).
- Logo en `public/logo.svg`.

## Uso real

Tablet en el car wash, a pleno sol y con manos mojadas: botones de 48 px o más, textos grises de `stone-600` hacia arriba
(contraste ≥ 4.5:1), nada que dependa de pasar el mouse.

## Componentes

- Íconos: solo los de `componentes/Iconos.tsx` (trazo 2). No usar emoji ni símbolos de texto (×, ⋯, ⌫, ✓, →) como ícono.
- Etiquetas de sección con `Etiqueta`, en oración normal. No usar MAYÚSCULAS con espaciado ni "eyebrows".
- Cantidades con `cuenta(n, "lavado", "lavados")` de `src/shared/texto.ts`, nunca "lavado(s)".
- Listas vacías explican qué va ahí y cómo llenarla, no "Nada aquí".
- Mientras carga una lista se usan bloques `Esqueleto` con su forma, no un spinner en medio.
- Ventanas (`Modal`) solo para tareas que necesitan atención completa: cobrar, detalle y formularios de crear o editar.
- Campos de formulario con `Campo` y la clase `campo` de `componentes/campos.tsx`; encendido/apagado con `Interruptor`.
- Cada pantalla nueva va en `src/client/navegacion.ts` con su permiso y módulo: así el menú, el «Más» y las rutas la esconden solos cuando el módulo está apagado.
- Gráficas: barras delgadas de un solo color (primario) con la punta redondeada y el valor al tocar; nada de pasteles ni dos ejes.

## Movimiento

Curvas en `estilos.css`: `--ease-salida` (respuestas) y `--ease-cajon` (avisos). Nunca `ease-in`, nunca `transition: all`.

| Qué | Cómo | Por qué |
| --- | --- | --- |
| Tocar cualquier botón | `presionable`: `scale(0.97)`, 160 ms | Se siente que la tablet "oyó" el toque |
| Tarjeta que cambia de columna | `aparece`: sube 6 px y aparece, 220 ms | Confirma a dónde se fue el carro |
| Abrir cobrar / detalle | `fondo-modal` + `panel-modal`, 240 ms | Que no salte de golpe |
| Aviso de abajo | `aviso`: entra desde abajo, 300 ms | Llama la atención sin estorbar |
| PIN equivocado | `sacudida` una vez, 360 ms | Se entiende sin leer |

Teclados (placa, PIN, montos): solo el hundido al tocar, sin más animación, porque se usan cientos de veces al día.
Con "reducir movimiento" activado en el aparato, todo queda en cambios de opacidad.

## Revisión antes de subir

`npm run build:demo` y revisar teléfono (390×844), tablet (820×1180 y 1180×820) y PC (1440×900):
sin desborde horizontal, todos los estados (vacío, cargando, error, bloqueado) y foco visible con teclado.
