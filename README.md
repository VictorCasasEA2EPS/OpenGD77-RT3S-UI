# Vista de menús RT3S — v0.1.0

En la parte superior del equipo, ↶ y ↷ giran el selector en ambos sentidos: cambian el canal, ajustan la frecuencia VFO o recorren el menú. Con SK2, cambian de zona hacia atrás o hacia delante. El botón ⏻ enciende y apaga el equipo; la barra contigua ajusta el volumen simulado de 0 a 100 % y recuerda el nivel en este navegador.

Abre [index.html](index.html) con Chrome o Edge. No necesita instalar paquetes. La vista arranca en **Canal** con memorias de ejemplo. Usa CANAL, VFO y BARRIDO para cambiar de vista; SK2 + VERDE muestra los detalles RX/TX. VERDE abre el menú principal; ↑/↓ recorre las memorias o los menús. El selector **Ir a una pantalla** permite saltar directamente a las vistas del firmware.

El teclado de la vista representa los botones del RT3S: VERDE, ROJO, selector, SK1, SK2, PTT, flechas y números. Pulsa SK1, SK2 o PTT y después otra tecla para una combinación; el botón **Mantener siguiente tecla** simula una pulsación larga. Por ejemplo, **SK1 + VERDE** abre el menú rápido, **SK2 + VERDE** enseña los detalles RX/TX y **SK2 + \*** cambia FM/C4FM/DMR. **ROJO** alterna entre Canal y VFO cuando estás en la pantalla principal. **\*** y un número de 1 a 9 abre una casilla rápida de ejemplo. También puedes usar F1 para SK1, F2 para SK2, espacio para PTT y L para «Mantener».

Pulsa **?** en la esquina superior derecha del equipo para abrir la guía de controles en texto. Las funciones de radio, tonos, llamadas, bloqueos y arranque especiales se representan con datos de muestra; el simulador no transmite ni ejecuta el firmware.

La pantalla reproduce el tamaño de 160 × 128, las fuentes bitmap, los textos y el orden de las listas del objetivo `PLATFORM_MDUV380`. El panel permite editar las memorias, frecuencias, modo, TG, TS, CC, batería, señal, GPS, satélite y listas de contactos. Los cambios se ven al instante y se guardan en el almacenamiento local del navegador. También puedes guardar una captura PNG de la pantalla.

La vista sirve para inspeccionar la **apariencia y la navegación**. No ejecuta el archivo `.bin`, ni emula el microcontrolador, la radio, la pantalla física o el codeplug. Las pantallas de canal y VFO siguen las posiciones principales de `uiChannelMode.c`, `uiVFOMode.c` y `uiUtilities.c`; las vistas de RSSI, GPS, satélite y batería usan datos de demostración y una aproximación visual. En los ajustes los valores y colores son muestras. El selector Español/English permite previsualizar las traducciones incluidas en el repositorio. En el firmware real, el inglés está integrado y el español aparece en el menú Idioma después de cargarlo como idioma de usuario mediante CPS.

Para probar varias versiones del código fuente, cada versión debe estar en una carpeta que contenga `MDUV380_firmware\application`. También se acepta seleccionar directamente la carpeta `MDUV380_firmware\application`. No selecciones `MDUV380_firmware` a secas ni un archivo `.bin`.

Abre PowerShell en la carpeta de este simulador y ejecuta:

```powershell
py -3 serve.py
```

Abre `http://127.0.0.1:8765/`. En **Código fuente a simular**, pega la ruta de la carpeta de la versión y pulsa **Cargar versión**. Por ejemplo, puedes cargar `C:\Users\vcasa\Documents\ProyectosVS\opengd77-rt3s-experiments`. La página valida los archivos necesarios, regenera los datos y se recarga con esa versión. Para probar otra, cambia la ruta en el mismo campo. Si la ruta no existe o la versión no es compatible con el extractor, verás una alerta y se conservará la versión anterior.

La recarga automática observa los archivos del simulador y, cuando hay una versión cargada, también sus textos, fuentes y listas de opciones. **No convierte cambios arbitrarios en el código C de dibujo**; esos cambios requieren actualizar el renderizador [simulator.js](simulator.js). El editor de datos de la página sí refleja los cambios inmediatamente, sin recargar.

Si prefieres iniciar el servidor con una versión ya seleccionada, usa:

```powershell
py -3 serve.py --firmware-root "C:\Users\vcasa\Documents\ProyectosVS\opengd77-rt3s-experiments"
```

La ruta puede ser la raíz del repositorio o su carpeta `MDUV380_firmware/application`. El servidor regenera `data.js` al arrancar y al detectar cambios en fuentes, traducciones y listas de opciones compatibles.

El proyecto contiene [data.js](data.js), así que funciona sin el repositorio de firmware. Para regenerar los datos desde un repositorio disponible en otra ubicación:

```powershell
py -3 generate_data.py --firmware-root C:\ruta\al\repositorio
```

El generador lee los archivos de `MDUV380_firmware/application` y escribe [data.js](data.js). Las fuentes proceden de `HX8353E_charset.h`; las posiciones de menú siguen `uiGlobals.h`, `menuSystem.c` y `menuDisplayMenuList.c`.

## Ejecutable portable para Windows

El paquete `OpenGD77-RT3S-UI-v0.1.0-windows-portable.zip` contiene una carpeta con `OpenGD77-RT3S-UI.exe`. Extrae la carpeta completa en una ubicación donde puedas escribir y ejecuta el `.exe`. Se abrirá la vista en el navegador predeterminado; deja abierta la ventana de consola mientras lo uses y ciérrala para detener el servidor. No requiere instalar Python. Para cambiar el código fuente, usa el campo **Código fuente a simular** de la página.

Para reproducir el paquete desde el código fuente en Windows:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-build.txt
.\.venv\Scripts\python.exe build_portable.py
```

El proyecto incluye fuentes y textos derivados de OpenGD77. La distribución es solo **no comercial** y debe incluir [license.txt](license.txt) y [NOTICE.md](NOTICE.md). El paquete incorpora también la licencia del intérprete Python. No incluye firmware binario ni códec AMBE.
