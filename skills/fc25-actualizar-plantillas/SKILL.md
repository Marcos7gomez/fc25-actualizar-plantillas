---
name: fc25-actualizar-plantillas
description: Actualiza plantillas (squad files) de EA SPORTS FC 25 en PC para modo Carrera con los datos de FC 27 (planteles, traspasos, juveniles nuevos, atributos completos, medias, potencial, físico y dorsales), editando una copia del archivo con eafc-db-kit. Sirve para ligas enteras (LPF, Sudamérica, MLS, Europa) o un solo club.
---

# Actualizar plantillas de FC 25 con datos de FC 27 (PC, modo Carrera)

Probado en diciembre de 2026, con archivos que cargaron bien en el juego:
- **Boca 2026:** salidas, llegadas y juveniles creados.
- **LPF 2026:** 28 equipos, 861 jugadores.
- **CONMEBOL 2026:** 29 equipos de Libertadores/Sudamericana.
- **America 2026:** + 29 equipos de la MLS, generado y pendiente de prueba.

Las tandas se encadenan: cada archivo se arma sobre el anterior.
Todo se hace sobre una **copia** del archivo. El original del usuario nunca se toca y los archivos nuevos no pisan ninguno.

## Reglas que no se negocian

1. **Toda escritura de la librería pasa después por `reacomodar.mjs`.** Si no, FC 25 dice "archivo dañado" (ver Problemas).
2. **Datos oficiales de FC 27, no estimaciones.** Fuente: FIFACM, con atributos uno por uno.
3. **Retoques del usuario solo si los pide, y nunca bajan un valor oficial.** Si pide un tope, por ejemplo "77 como mucho",
   el oficial manda cuando es mayor. Lo aplica `ajustes.json`.
4. **Pedir prueba en el juego antes de cada tanda nueva.** Orden usado: LPF → Sudamérica → MLS/América → Europa → selecciones.

## Archivos

- **Carpeta:** `%LOCALAPPDATA%\EA SPORTS FC 25\settings`.
- **Plantillas:** `Squads<fecha>`, sin extensión. Ignorar `SquadOnline*`, `FutSquads*` y `ManagerCareer*`.
- **Salida:** misma carpeta, nombre nuevo del mismo estilo, por ejemplo `Squads20261210240000001`.
  Antes de copiar, comprobar que no exista: `test -e ... && echo EXISTE`.
- **Nombre en el juego** (`nombreEnJuego`): Latin-1 y corto. Cabe en el espacio del nombre anterior, unos 13 caracteres.
  "Sudamerica 2026" falló con INVALID_WRITE y "CONMEBOL 2026" anduvo.

## Herramientas

```bash
npm install eafc-db-kit@1.1.0 --ignore-scripts   # MIT; anduvo con Node 22 y 24
```
Copiar `scripts/` al directorio de trabajo, junto a `node_modules`.

| Script | Para qué |
|---|---|
| `consultar.mjs <squad> info\|plantel\|buscar\|equipos\|ligas\|naciones ...` | Solo lectura: ids de equipos, ligas, jugadores y países |
| `fifacm_navegador.js` | Código para pegar en el navegador integrado (en fifacm.com): baja planteles, fichas y destinos de FC 27 |
| `sacar_json.cjs <tool-results.txt> <salida.json>` | Saca el JSON `@@...@@` de una salida grande del navegador guardada en archivo |
| `cruzar.mjs <squad> <planteles.json>` | Cuenta, sin editar, cuántos jugadores siguen en el mismo club, cambian de club, son nuevos o tienen nombres que chocan |
| `salientes.mjs <squad> <planteles.json> <out.json>` | Jugadores de los equipos objetivo que no siguen: hay que buscarles destino |
| `actualizar_fc27.mjs <origen> <config.json> <intermedio>` | **Script principal por tandas.** Hace salidas, llegadas, altas, atributos, físico, posiciones, filigranas, pierna mala y dorsales. Deja `<intermedio>.log.txt` |
| `reacomodar.mjs <original> <intermedio> <final>` | **Obligatorio.** Rearma las tablas en su lugar y tamaño originales, recalcula los CRC y firma el archivo |
| `crcdb.mjs <squad>` | Verifica los CRC internos. Tiene que decir `tablas con CRC malo: 0` |
| `firmar.mjs <squad> [--check]` | Verifica o corrige la firma externa (CRC32 en el byte 218) |
| `verificar.mjs <original> <final>` | Muestra tamaño (tiene que ser igual), nombre, filas por tabla y vínculos rotos |
| `tablas.mjs <a> <b>` | Diagnóstico: compara cabeceras de tablas entre dos archivos |
| `aplicar_plan.mjs <origen> <plan.json> <intermedio>` | Flujo viejo para un solo club con plan manual (`ejemplos/plan-boca-2026.json`). También requiere reacomodar después |

## Flujo por tanda (liga o región)

1. **Ids de equipos:** `consultar.mjs <squad> ligas "LPF|MLS"`.
   - **Ids conocidos:** LPF = 353, MLS = 39, Libertadores = 1003, Sudamericana = 1014. Agentes Libres = 111592.
   - **Sudamericanos:** los brasileños, chilenos, colombianos, etc. de FC 25 solo están en las ligas de las copas.
   - **Sin México:** FC 25 no tiene clubes mexicanos.
   - **teamId:** los de FC 25 coinciden con los de FC 27/FIFACM. También coinciden los playerId y los ids de nación.
2. **Bajar FC 27 con el navegador integrado:** abrir `https://www.fifacm.com/`, pegar `fifacm_navegador.js` con la herramienta javascript y llamar:
   - `bajarEquipos([ids])`. Los equipos que dan 404 o null no existen en FC 27; se dejan como están.
   - `bajarFichas([ids de todos los jugadores sin ficha previa])`. Tarda alrededor de 1 jugador por segundo.
   - Consultar el progreso cada ~40 s. Exportar con `'@@'+JSON.stringify(...)+'@@'` y guardar con `sacar_json.cjs`.
   - Juntar todas las fichas en un único `fichas_todas.json` que crece tanda a tanda.
   - Validar que ninguna ficha tenga menos de 29 atributos. Si hay, volver a pedirla.
3. **`cruzar.mjs`** para ver el volumen. Después **`salientes.mjs`**, y `bajarDestinos([salientes])` → `destinos.json`.
   Las dos bajadas pueden correr juntas, pero con 2 procesos cada una como mucho.
4. **config.json** (ver `ejemplos/config-lpf-2026.json`):
   - **Claves:** `planteles`, `fichas`, `destinos`, `ajustes` (opcional), `soloDatos` (opcional) y `nombreEnJuego`.
   - **`soloDatos`:** archivo o lista de planteles de tandas anteriores. Así los jugadores con ajustes reciben sus retoques sin moverse de club.
5. Correr **`actualizar_fc27.mjs`**, después **`reacomodar.mjs`**, **`crcdb.mjs`**, **`firmar.mjs --check`** y **`verificar.mjs`**.
   - En la salida del script mirar **avisos** y la línea "Sin ficha FC 27". Corregir y regenerar desde el mismo origen.
6. **Revisar los planteles:** cada equipo con 23 a 38 jugadores, al menos 2 arqueros y una media de once razonable.
   Contar también agentes libres y nombres usados.
7. Copiar a `settings` con nombre nuevo. Guardar el log como `registro-<tanda>.txt`. Pedir prueba.

### Qué hace `actualizar_fc27.mjs`

- **Salidas:** el que no está en el plantel FC 27 de su club va a su club FC 27, si existe en FC 25, no es objetivo de la tanda y tiene menos de 52 jugadores.
  Si no, queda **libre**.
- **Llegadas:** se traspasa desde donde esté, incluidos los agentes libres.
- **Nuevos:** `createPlayer` con el **id de FC 27** (`autoGenerateId:false`).
  - **Si el id está ocupado en FC 25:** se crea con un id libre, se avisa y conserva su ficha. Pasó con Osaze Urhoghide.
  - **Limpieza:** después se borran sus filas de `createplayer`, `editedplayernames` y `cp_skeletal/flesh/fat` (clave `assetid`).
    Esas tablas tienen 80 lugares nomás.
  - **Ajustes del jugador:** `iscustomized=0`, `headassetid=id`, `headclasscode=1`. Quedan como jugadores "descargados", con cara genérica y nombre en `dcplayernames`.
- **Reintentos:** hasta 6 rondas, para planteles llenos o sin arquero de recambio.
- **Datos de FC 27:** atributos, media, potencial, posiciones (hasta 4), altura, peso, pie, edad, filigranas y pierna mala.
  - Recalcula las caras de la carta: pacdiv, shohan, paskic, driref, defspe y phypos.
  - **Fecha de nacimiento:** `(2026 − edad)-06-15`, porque FIFACM solo da la edad.
- **Dorsales:** el de FC 27. Los repetidos o faltantes van desde el 50.
- **Cesiones:** FIFACM pone a los cedidos afuera en "Loaned Players" y el extractor los ignora.
  Cada jugador aparece en el club donde juega.

### Mapeo de campos de FC 25

- **Filigranas:** `skillmoves` = estrellas − 1.
- **Pierna mala:** `weakfootabilitytypecode` = estrellas.
- **Pie hábil:** `preferredfoot` 1 = derecho, 2 = zurdo. La librería guarda "left" mal, así que se corrige después.
- **Posiciones:** `preferredposition1..4` usan los códigos POS de `comun.mjs`.
- **Fechas:** `birthdate` = días desde la época gregoriana.

## Problemas conocidos y su arreglo

- **"Archivo dañado", causa 1: firma vieja.** Los bytes 250..fin llevan un CRC32 zlib little-endian guardado en el byte 218.
  La librería no lo actualiza. El valor de 16 bytes en 82/230 es constante y no es un hash.
- **"Archivo dañado", causa 2: tablas compactadas.** eafc-db-kit 1.1.0 escribe solo las filas usadas de las tablas editadas y corre las demás.
  FC 25 espera cada tabla en su offset y con su capacidad originales.
  - `reacomodar.mjs` rearma cada tabla en su lugar y pone en cero los lugares libres.
  - Ajusta `res22` (offset 22, uint16) a 0xFFFF si no hay filas canceladas.
  - Recalcula los CRC de cabecera y cuerpo de cada tabla (CRC-32/MPEG-2) y la firma externa.
  - Corta si una tabla no cabe o tiene strings comprimidos.
- **Base embebida:** está en el offset 254, con 76 tablas, más un chunk BNRY de 117.589 bytes al final.
  El tamaño final tiene que ser idéntico al original.
- **Capacidades** (son límites):
  - `players` y `teamplayerlinks`: 27.000 cada una.
  - **`dcplayernames`: 6.000.** Es la tabla de nombres de los jugadores agregados, y tras LPF + Sudamérica + MLS ya estaba en 5.902.
    **Para Europa hay que liberar nombres.** La propuesta, no hecha todavía, es borrar agentes libres que no existen en FC 27; pedirle OK al usuario.
  - `playerloans`: 2.000.
  - `createplayer` y `cp_*`: 80.
- **Agentes Libres "lleno":** tiene más de 85 vínculos y la librería rechaza traspasos ahí por el límite de 52.
  Se pasa por el equipo auxiliar 131680 y se mueve el vínculo a mano, con dorsal 99 y posición 29. Lo resuelve el script.
- **Nombres:** el squad file casi no tiene nombres. Están en `playernames` de la base de la librería (`readTemplate`),
  que `comun.mjs` cachea en `~/.cache/fc25-plantillas`.
- **Escritura:** usar `saveIntegrity: 'preserve'`.
- **FIFACM:**
  - **Límite de pedidos:** con mucho paralelismo devuelve 404 falsos, 500 o fichas vacías.
    Usar pausas de 350-400 ms, 2 procesos como mucho y reintentos. Validar fichas con al menos 29 atributos.
  - **Navegación:** navegar la pestaña borra `window.*`.
  - **Corte de la herramienta:** a los 45 s. Lanzar los bucles sin await y consultar el progreso.
  - **Salidas grandes:** se guardan solas en `tool-results`; extraerlas con `sacar_json.cjs`.
- **Equipos que FC 27 no tiene:**
  - Clubes de FC 25 que ya no están en FC 27, como Internacional, Colo-Colo o los descendidos: se dejan con su plantel viejo.
  - Clubes de FC 27 que no existen en FC 25, como Santos, Millonarios o San Diego FC: la librería no crea equipos, así que sus fichajes quedan libres.
  - **Brasileños:** en FC 27 traen planteles de copa de 20 jugadores.
- **Edades:** FC 25 arranca la carrera en 2024 y los jugadores se ven unos 2 años más jóvenes.
  El mod de Nexus "FC 25 – Start Career In 2026" lo corrige.
- **Caras:** los jugadores nuevos tienen cara genérica.

## Instrucciones para el usuario (darlas siempre)

1. Abrir FC 25 offline. Ir a Ajustes → Perfil → Cargar plantillas y elegir el nombre nuevo.
2. Al crear la carrera, elegir **"Usar plantillas actuales"**. No elegir "Descargar", porque pisa el archivo.
3. Usar **Auto-Pick** en los clubes editados.
4. Si algo falla, cargar el archivo anterior, que sigue en la carpeta.
5. Solo offline: FC 25 tiene el anticheat de EA.
