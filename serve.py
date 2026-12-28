"""Local preview server, usable without a firmware checkout."""

import json
import sys
import threading
import time
import argparse
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import generate_data

HERE = Path(__file__).resolve().parent
APP = None
VERSION = [time.time_ns()]
SOURCE_LOCK = threading.RLock()
SOURCE_REVISION = [0]

WATCHED = [
    HERE / "index.html", HERE / "simulator.js", HERE / "data.js",
    HERE / "generate_data.py",
]
SOURCE_FILES = set()
REQUIRED_FILES = (
    "include/hardware/HX8353E_charset.h",
    "include/user_interface/languages/uiLanguage.h",
    "include/user_interface/languages/spanish.h",
    "include/user_interface/languages/english.h",
    "source/user_interface/menuSystem.c",
    "source/user_interface/menuThemeOptions.c",
    "source/user_interface/menuGeneralOptions.c",
    "source/user_interface/menuRadioOptions.c",
    "source/user_interface/menuDisplayOptions.c",
    "source/user_interface/menuSoundOptions.c",
    "source/user_interface/menuAPRSOptions.c",
)


def configure_firmware(path):
    global APP
    application = resolve_firmware(path)
    with SOURCE_LOCK:
        error = regenerate(application)
        if error:
            raise ValueError(error)
        APP = application
        SOURCE_FILES.clear()
        SOURCE_FILES.update(application / relative for relative in REQUIRED_FILES)
        SOURCE_REVISION[0] += 1
        VERSION[0] = time.time_ns()
    return application


def resolve_firmware(path):
    candidate = path.expanduser().resolve()
    if not candidate.is_dir():
        raise ValueError(f"La carpeta no existe: {candidate}")
    application = candidate / "MDUV380_firmware" / "application"
    if not application.is_dir():
        application = candidate
    missing = [relative for relative in REQUIRED_FILES if not (application / relative).is_file()]
    if missing:
        raise ValueError(
            f"La carpeta no contiene el código fuente MDUV380 esperado. "
            f"Falta {missing[0]}. Selecciona la raíz del repositorio o MDUV380_firmware/application."
        )
    return application


def regenerate(application):
    try:
        generate_data.generate(application, HERE / "data.js")
    except Exception as error:
        print(f"Error al generar datos: {error}", file=sys.stderr, flush=True)
        return f"No se pudieron extraer los datos de esta versión: {type(error).__name__}: {error}"
    return None


def modified_times():
    result = {}
    for path in set(WATCHED) | SOURCE_FILES:
        try:
            result[path] = path.stat().st_mtime_ns
        except FileNotFoundError:
            result[path] = 0
    return result


def watch():
    with SOURCE_LOCK:
        previous = modified_times()
        revision = SOURCE_REVISION[0]
    while True:
        time.sleep(0.7)
        with SOURCE_LOCK:
            current = modified_times()
            if revision != SOURCE_REVISION[0]:
                revision = SOURCE_REVISION[0]
                previous = current
                continue
            changed = {path for path in current.keys() | previous.keys() if current.get(path) != previous.get(path)}
            if not changed:
                continue
            if SOURCE_FILES and (changed & SOURCE_FILES or HERE / "generate_data.py" in changed):
                regenerate(APP)
                current = modified_times()
            VERSION[0] = time.time_ns()
            previous = current


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(HERE), **kwargs)

    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/__version":
            self.send_json(200, {"version": VERSION[0]})
            return
        if self.path == "/__source":
            with SOURCE_LOCK:
                path = str(APP) if APP else None
            self.send_json(200, {"path": path})
            return
        if self.path == "/data.js":
            with SOURCE_LOCK:
                body = (HERE / "data.js").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        if self.path != "/__source":
            self.send_error(404)
            return
        host = self.headers.get("Host", "")
        origin = self.headers.get("Origin")
        if host.split(":")[0] not in ("127.0.0.1", "localhost") or (origin and origin != f"http://{host}"):
            self.send_json(403, {"error": "La selección de código fuente solo está disponible desde el servidor local."})
            return
        if self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower() != "application/json":
            self.send_json(415, {"error": "La solicitud debe contener JSON."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8192:
                raise ValueError("La ruta está vacía o es demasiado larga.")
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            path = data.get("path") if isinstance(data, dict) else None
            if not isinstance(path, str) or not path.strip():
                raise ValueError("Escribe la ruta de la carpeta del código fuente.")
            if len(path) > 4096:
                raise ValueError("La ruta es demasiado larga.")
            application = configure_firmware(Path(path.strip().strip('"')))
        except (ValueError, OSError, UnicodeDecodeError) as error:
            self.send_json(400, {"error": str(error)})
            return
        self.send_json(200, {"path": str(application)})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=0 if getattr(sys, "frozen", False) else 8765)
    parser.add_argument("--firmware-root", type=Path, help="Repositorio del firmware o carpeta MDUV380_firmware/application")
    parser.add_argument("--no-browser", action="store_true", help="No abrir el navegador al iniciar el ejecutable")
    args = parser.parse_args()
    if args.firmware_root:
        try:
            configure_firmware(args.firmware_root)
        except ValueError as error:
            parser.error(str(error))
    elif not getattr(sys, "frozen", False):
        candidate = HERE.parents[1] / "MDUV380_firmware/application"
        if candidate.is_dir():
            configure_firmware(candidate)
    if SOURCE_FILES:
        print(f"Código fuente: {APP}", flush=True)
    threading.Thread(target=watch, daemon=True).start()
    with ThreadingHTTPServer(("127.0.0.1", args.port), PreviewHandler) as server:
        address = f"http://127.0.0.1:{server.server_port}/"
        print(f"Vista: {address}", flush=True)
        if getattr(sys, "frozen", False) and not args.no_browser:
            webbrowser.open(address)
        server.serve_forever()


if __name__ == "__main__":
    main()
