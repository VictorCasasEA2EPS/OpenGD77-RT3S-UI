"""Extract menu labels and bitmap fonts from the MDUV380 firmware sources."""

import json
import re
import argparse
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = ROOT / "MDUV380_firmware/application"
UI = BASE / "source/user_interface"
LANG = BASE / "include/user_interface/languages"
FLAGS = {"PLATFORM_MDUV380", "HAS_COLOURS", "HAS_GPS", "HAS_SOFT_VOLUME", "LOG_GPS_DATA"}


def source(path, encoding="utf-8"):
    return path.read_text(encoding=encoding)


def active_lines(src):
    """Keep the branches compiled for the default MDUV380 target."""
    stack = []
    enabled = True
    output = []

    def condition(expr):
        expr = re.sub(r"defined\s*\(\s*(\w+)\s*\)",
                      lambda m: "True" if m[1] in FLAGS else "False", expr)
        expr = re.sub(r"defined\s+(\w+)",
                      lambda m: "True" if m[1] in FLAGS else "False", expr)
        expr = expr.replace("&&", " and ").replace("||", " or ").replace("!", " not ")
        if not re.fullmatch(r"[\s()TrueFalsandorot01]+", expr):
            raise ValueError(f"Unsupported preprocessor condition: {expr}")
        return bool(eval(expr, {"__builtins__": {}}, {}))

    for line in src.splitlines():
        match = re.match(r"\s*#\s*(if|ifdef|ifndef|elif|else|endif)\b(.*)", line)
        if not match:
            if enabled:
                output.append(line)
            continue
        directive, arg = match.groups()
        arg = arg.split("//", 1)[0].strip()
        if directive in ("if", "ifdef", "ifndef"):
            yes = condition(arg) if directive == "if" else (arg in FLAGS)
            if directive == "ifndef":
                yes = not yes
            stack.append([enabled, yes])
            enabled = enabled and yes
        elif directive == "elif":
            parent, seen = stack[-1]
            yes = (not seen) and condition(arg)
            stack[-1][1] |= yes
            enabled = parent and yes
        elif directive == "else":
            parent, seen = stack[-1]
            enabled = parent and not seen
            stack[-1][1] = True
        else:
            enabled = stack.pop()[0]
    return "\n".join(output)


def language(name):
    src = source(LANG / f"{name}.h", "cp1252")
    return dict(re.findall(r'^\s*\.(\w+)\s*=\s*"((?:\\.|[^"\\])*)"', src, re.M))


def fonts():
    src = source(BASE / "include/hardware/HX8353E_charset.h")
    result = {}
    for name in ("font_6x8", "font_8x8", "font_8x16"):
        body = re.search(rf"const uint8_t {name}\[\]\s*=\s*\{{(.*?)\}};", src, re.S)[1]
        body = re.sub(r"//[^\n]*", "", body)
        body = re.sub(r"/\*.*?\*/", "", body, flags=re.S)
        numbers = [int(token, 0) for token in re.findall(r"0x[0-9A-Fa-f]+|\b\d+\b", body)]
        assert numbers[0] == 0 and numbers[2] == 33 and numbers[4] == (6 if name == "font_6x8" else 8)
        assert len(numbers) >= 8 + (numbers[3] - numbers[2] + 1) * numbers[7]
        result[name] = numbers
    return result


def menu_items(name):
    src = active_lines(source(UI / "menuSystem.c"))
    body = re.search(rf"(?:static )?const menuItemNewData_t {name}\[\]\s*=\s*\{{(.*?)\}};", src, re.S)[1]
    return [int(number) for number in re.findall(r"\{\s*(\d+)\s*,\s*MENU_\w+\s*\}", body)]


def option_fields(file):
    src = active_lines(source(UI / file))
    enum_body = re.search(r"\benum\s*\{(.*?)\};", src, re.S)[1]
    names = [m[1] for m in re.finditer(r"\b([A-Z][A-Za-z_0-9]+)\s*(?:=\s*\w+)?\s*,", enum_body)]
    names = [name for name in names if not name.startswith("NUM_")]
    update = re.search(r"static void updateScreen\(bool isFirstRun\)\s*\{", src)
    if not update:
        raise ValueError(f"Cannot find updateScreen in {file}")
    body = src[update.end():]
    found = {}
    for match in re.finditer(r"\bcase\s+(\w+)\s*:", body):
        key = match[1]
        if key in names and key not in found:
            next_case = re.search(r"\bcase\s+\w+\s*:", body[match.end():])
            segment = body[match.end():match.end() + next_case.start()] if next_case else body[match.end():]
            label = re.search(r"leftSide\s*=\s*currentLanguage->(\w+)", segment)
            if label:
                found[key] = label[1]
    missing = [name for name in names if name not in found]
    if missing:
        raise ValueError(f"Missing option labels in {file}: {missing}")
    return [found[name] for name in names]


def generate(firmware_root=None, target=None):
    global BASE, UI, LANG
    candidate = Path(firmware_root).resolve() if firmware_root else BASE
    BASE = candidate / "MDUV380_firmware/application" if (candidate / "MDUV380_firmware/application").is_dir() else candidate
    if not (BASE / "include/hardware/HX8353E_charset.h").is_file():
        raise ValueError(f"No se encuentra el código del firmware en {candidate}")
    UI = BASE / "source/user_interface"
    LANG = BASE / "include/user_interface/languages"
    struct = source(LANG / "uiLanguage.h")
    fields = re.findall(r"const char (\w+)\[LANGUAGE_TEXTS_LENGTH\]", struct)
    data = {
        "fonts": fonts(),
        "languages": {name: language(name) for name in ("spanish", "english")},
        "menuFields": fields,
        "menus": {
            "main": menu_items("mainMenuItems"),
            "contacts": menu_items("contactMenuItems"),
            "options": menu_items("optionsMenuItems"),
        },
        "optionFields": {
            key: option_fields(file)
            for key, file in {
                "general": "menuGeneralOptions.c",
                "radio": "menuRadioOptions.c",
                "display": "menuDisplayOptions.c",
                "sound": "menuSoundOptions.c",
                "aprs": "menuAPRSOptions.c",
            }.items()
        },
        "themeFields": re.findall(
            r"themeEntries\[THEME_ITEM_\w+\]\s*=\s*currentLanguage->(\w+)",
            source(UI / "menuThemeOptions.c"),
        ),
    }
    target = Path(target) if target else HERE / "data.js"
    notice = "/* Derived OpenGD77 data. Copyright (C) 2019-2025 OpenGD77 contributors. Non-commercial use only; see license.txt and NOTICE.md. */\n"
    target.write_text(notice + "window.PREVIEW_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"Generated {target} ({target.stat().st_size} bytes)")
    print("Menu entries:", {name: len(items) for name, items in data["menus"].items()})
    print("Option entries:", {name: len(items) for name, items in data["optionFields"].items()})
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--firmware-root", type=Path, help="Repositorio de firmware o carpeta MDUV380_firmware/application")
    args = parser.parse_args()
    try:
        generate(args.firmware_root)
    except ValueError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
