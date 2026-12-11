# fc25-actualizar-plantillas

Skill / plugin para **Claude Code** que actualiza las plantillas (squad files) de **EA SPORTS FC 25 en PC** para el modo Carrera
con los datos de **FC 27**: planteles actuales, traspasos, juveniles nuevos, atributos uno por uno, media, potencial,
posiciones, altura, peso, pie, filigranas, pierna mala y dorsales.

Siempre trabaja sobre una **copia** del archivo de plantillas: el original no se modifica nunca.

## Qué hace

- **Baja los datos de FC 27** de [FIFACM](https://www.fifacm.com) con un extractor que se pega en el navegador.
  Baja planteles por equipo, fichas completas de cada jugador y el club actual de los que se van.
- **Cruza esos datos con el squad file de FC 25.** Los ids de equipos, jugadores y naciones coinciden entre FC 25 y FC 27.
  Para cada jugador decide:
  - **Sale:** si deja un club, va a su club real si existe en FC 25 o, si no, queda como agente libre.
  - **Llega:** si ya existe en FC 25, se lo traspasa a su club nuevo.
  - **Nuevo:** si no existe, se lo crea como jugador "descargado", con su id de FC 27 y su nombre.
- **Aplica los datos oficiales de FC 27:** atributos, media, potencial, posiciones, físico, pie, filigranas, pierna mala y dorsal.
  También recalcula las caras de la carta.
- **Admite retoques manuales** (`ajustes.json`) que nunca bajan un valor oficial.
- **Deja el archivo cargable por el juego:** rearma las tablas en su tamaño original y recalcula todos los CRC y la firma externa.

Probado con la Liga Profesional Argentina completa, los equipos de Libertadores/Sudamericana y la MLS, por tandas encadenadas.

## Por qué hace falta `reacomodar.mjs`

[eafc-db-kit](https://www.npmjs.com/package/eafc-db-kit) 1.1.0 lee y escribe la base, pero un archivo guardado con la librería
FC 25 lo da por **dañado**, por dos razones:

1. **Firma vieja:** la librería no recalcula la firma externa, un CRC32 zlib de los bytes 250..fin guardado en el byte 218.
2. **Tablas compactadas:** escribe solo las filas usadas de cada tabla editada y corre las tablas siguientes.
   FC 25 espera cada tabla en su offset y con su capacidad originales.

`reacomodar.mjs` vuelve a poner cada tabla en su lugar y tamaño originales. Recalcula los CRC de cada tabla (CRC-32/MPEG-2)
y la firma del archivo. El resultado queda del mismo tamaño que el original.

## Requisitos

- Node.js 22 o superior.
- `npm install eafc-db-kit@1.1.0 --ignore-scripts`
- FC 25 para PC. Los archivos están en `%LOCALAPPDATA%\EA SPORTS FC 25\settings\Squads*`.

## Uso rápido (por tanda)

```bash
node scripts/consultar.mjs <squad> ligas "LPF|MLS"                # ids de equipos
# bajar planteles, fichas y destinos con scripts/fifacm_navegador.js -> planteles.json, fichas.json, destinos.json
node scripts/cruzar.mjs <squad> planteles.json                    # cuántos siguen, cambian o son nuevos
node scripts/salientes.mjs <squad> planteles.json salientes.json  # a quién hay que buscarle destino
node scripts/actualizar_fc27.mjs <squad> config.json intermedio   # aplica todo (salida intermedia)
node scripts/reacomodar.mjs <squad> intermedio <salida>           # OBLIGATORIO: deja el archivo cargable
node scripts/crcdb.mjs <salida> && node scripts/firmar.mjs <salida> --check && node scripts/verificar.mjs <squad> <salida>
```

El detalle completo del flujo, los límites (capacidad de tablas, nombres) y los problemas conocidos está en
[`skills/fc25-actualizar-plantillas/SKILL.md`](skills/fc25-actualizar-plantillas/SKILL.md).

## En el juego

1. Abrir FC 25 **offline**. Ir a Ajustes → Perfil → Cargar plantillas y elegir el archivo nuevo.
2. Al crear la carrera, elegir **"Usar plantillas actuales"**, no "Descargar".
3. Usar Auto-Pick en los clubes editados.

## Avisos

- Solo para uso offline y personal. FC 25 tiene anticheat en los modos online.
- Los jugadores creados tienen cara genérica.
- Este proyecto no está afiliado a EA SPORTS ni a FIFACM. Los datos de FC 27 son propiedad de sus dueños: no se incluyen en el repositorio.

## Instalación en Claude Code

Cloná el repositorio y agregalo como plugin, o copiá la carpeta `skills/fc25-actualizar-plantillas` a `~/.claude/skills/`.
Después pedile a Claude, por ejemplo: *"actualizá la Liga Argentina de mi FC 25 con los datos de FC 27"*.

## Licencia

[MIT](LICENSE): cualquiera puede usar, copiar, modificar y compartir este código, también en sus propios proyectos,
manteniendo el aviso de licencia.
