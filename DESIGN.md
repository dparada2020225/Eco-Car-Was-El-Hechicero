# Diseño de la app (El Hechicero)

Reglas para que cualquier cambio futuro se vea y se sienta igual. Salen de las skills de diseño
Impeccable (modo "Operate": herramienta de trabajo), Taste Skill y las de Emil Kowalski.

## Identidad

- Colores solo en `src/client/estilos.css` (`@theme`): **primario** azul del sombrero, **secundario** carbón del escudo.
  Ámbar = en espera, agua = lavando, verde = listo, carbón = entregado. El color marca estado o acción principal, nunca decoración.
- Las columnas y los botones del tablero usan fondos vivos (`amber-400`, `celeste-400`, `verde-400`) con texto `carbon-950`:
  se leen a pleno sol. No poner texto blanco sobre celeste o verde.
- Letra: Nunito. Las placas van en Barlow Semi Condensed (`font-placa`), y solo las placas. Montos siempre con `tabular` (los números no bailan al cambiar).
- Logo en `public/logo.svg`.

## Uso real

Tablet en el car wash, a pleno sol y con manos mojadas: botones de 48 px o más, textos grises de `stone-600` hacia arriba
(contraste ≥ 4.5:1), nada que dependa de pasar el mouse.

## Componentes

- La placa es la identidad de cada carro: en el tablero y al registrar se dibuja con `componentes/Placa.tsx`; en listas y tablas, `font-placa`.
- En el tablero solo el botón de color mueve el carro; tocar el resto de la tarjeta abre el detalle.
- Bordes solo en lo que se toca. Los datos (total del día, tarjetas del tablero) van sin borde.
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

## Página pública

- El hechicero del logo es el protagonista y su barba es la espuma (`barbaDeEspuma` en `src/publico/pagina.ts`). Es lo único llamativo: lo demás va tranquilo.
- Letras: Lilita One en títulos y Nunito en el resto. Nada de serif ni palabras sueltas de otro color.
- Se mueven la animación del detallado, las cintas de fotos de «Así quedan» y el globo de Visítanos (a Denil le gustan: se quedan).
- Para jugar: el hechicero suelta burbujas al tocarlo (los ojos no se mueven: a Denil no le gustó) y el letrero de abierto o cerrado (`shared/horario.ts`, sale del horario de Ajustes).
- Nada usa WebGL: debe verse igual en todos los aparatos.
- El mapa es interactivo (`mapa.ts`, Leaflet con OpenStreetMap en los azules de la marca). La versión ilustrada no gustó.
- Lo que flota es de vidrio (`src/publico/vidrio.ts`): menú, botones, letrero, textos sobre fotos, controles del video, datos de Visítanos y barra del teléfono. Siempre sobre color o foto, sin vidrio dentro de vidrio, y el texto con contraste ≥ 4.5:1. La app interna no lleva vidrio: se usa a pleno sol.
- En el detallado nada cambia de golpe: la pastilla del botón escogido se estira hasta el siguiente (`.gota`) y el video pasa de un vehículo o paso a otro con un fundido. Con «reducir movimiento», la pastilla no se estira.
- La portada no cambia en modo oscuro.
- Se dice «detallado», no «detailing».
