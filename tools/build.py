#!/usr/bin/env python3
"""Собирает dist/bumper-wars-<версия>.zip для itch.io: python3 tools/build.py 1.0.0"""
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMPORT = re.compile(r"(?:from|import)\s*\(?\s*'(\.[^']+)'")


def exists_exact(path: Path) -> bool:
    # диск macOS не различает регистр, а сервер itch.io различает
    path = Path(os.path.normpath(path))
    return all(part in os.listdir(parent) for parent, part in zip([ROOT, *(ROOT / p for p in list(path.relative_to(ROOT).parents)[-2::-1])], path.relative_to(ROOT).parts))


def main() -> int:
    version = sys.argv[1] if len(sys.argv) > 1 else 'dev'
    if not re.fullmatch(r'[\w.-]+', version):
        print('Версия: только буквы, цифры, точка и дефис')
        return 1
    if subprocess.run([sys.executable, str(ROOT / 'tests/check_layers.py')]).returncode:
        return 1
    files = [ROOT / 'index.html', *sorted((ROOT / 'css').rglob('*.css')), *sorted((ROOT / 'js').rglob('*.js'))]
    bad = [f'{f.relative_to(ROOT)} -> {ref}' for f in files if f.suffix == '.js' for ref in IMPORT.findall(f.read_text('utf-8')) if not exists_exact(f.parent / ref)]
    if bad:
        print('Импорты не совпадают с файлами:', *bad, sep='\n  ')
        return 1
    out = ROOT / 'dist' / f'bumper-wars-{version}.zip'
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(f, f.relative_to(ROOT).as_posix())
    print(f'{out.relative_to(ROOT)}: {len(files)} файлов, {out.stat().st_size // 1024} КБ')
    return 0


sys.exit(main())
