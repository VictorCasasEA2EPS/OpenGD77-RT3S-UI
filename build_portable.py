"""Build the Windows portable package using the project's virtual environment."""

import shutil
import subprocess
import sys
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
PACKAGE = DIST / "OpenGD77-RT3S-UI"
ARCHIVE = DIST / "OpenGD77-RT3S-UI-v0.1.0-windows-portable.zip"


def main():
    if sys.prefix == sys.base_prefix:
        raise SystemExit("Ejecuta este script con .venv\\Scripts\\python.exe.")
    if PACKAGE.exists() or ARCHIVE.exists():
        raise SystemExit("Ya existe un paquete v0.1.0 en dist. Retíralo antes de recompilar.")

    command = [
        sys.executable, "-m", "PyInstaller", "--onedir", "--contents-directory", ".",
        "--name", "OpenGD77-RT3S-UI", "--version-file", "version_info.txt",
    ]
    for name in ("index.html", "simulator.js", "data.js", "license.txt", "NOTICE.md"):
        command.extend(("--add-data", f"{name};."))
    command.append("serve.py")
    subprocess.run(command, cwd=ROOT, check=True)

    python_license = Path(sys.base_prefix) / "LICENSE.txt"
    if not python_license.is_file():
        raise SystemExit(f"No se encontró la licencia de Python: {python_license}")
    shutil.copy2(python_license, PACKAGE / "PYTHON_LICENSE.txt")
    shutil.copy2(ROOT / "README.md", PACKAGE / "README.md")
    with zipfile.ZipFile(ARCHIVE, "w", zipfile.ZIP_DEFLATED) as bundle:
        for file in PACKAGE.rglob("*"):
            if file.is_file():
                bundle.write(file, file.relative_to(DIST))
    print(f"Ejecutable: {PACKAGE / 'OpenGD77-RT3S-UI.exe'}")
    print(f"Paquete: {ARCHIVE}")


if __name__ == "__main__":
    main()
