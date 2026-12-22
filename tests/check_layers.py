"""Проверяет направление зависимостей между слоями и чистоту sim."""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'js'
ALLOWED = {
    'sim': {'sim', 'content'},
    'content': {'content', 'sim'},  # sim нужен только картам, см. ниже
    'input': {'input', 'sim', 'content'},
    'render': {'render', 'sim', 'content', 'ui/i18n'},
    'audio': {'audio', 'sim', 'content'},
    'ui': {'ui', 'render', 'sim', 'content', 'input'},
    'net': {'net', 'sim', 'content'},
}
IMPURE = re.compile(r'\b(document|window|Math\.random|performance|Date\.now|localStorage|navigator)\b')
errors = []

for f in sorted(ROOT.rglob('*.js')):
    rel = f.relative_to(ROOT)
    layer = rel.parts[0]
    code = re.sub(r'/\*.*?\*/|//[^\n]*', '', f.read_text(), flags=re.S)
    if layer in ('sim', 'content') and (m := IMPURE.search(code)):
        errors.append(f'{rel}: {m.group()} в чистом слое')
    for imp in re.findall(r"""from\s+['"]([^'"]+)['"]""", code):
        target = (f.parent / imp).resolve()
        if not target.exists():
            errors.append(f'{rel}: нет файла {imp}')
            continue
        t = target.relative_to(ROOT)
        if layer != 'app' and t.parts[0] not in ALLOWED[layer] and '/'.join(t.parts[:2]) not in ALLOWED[layer]:
            errors.append(f'{rel}: импорт из {t}')
        if layer == 'content' and t.parts[0] == 'sim' and rel.parts[1] != 'maps':
            errors.append(f'{rel}: данные не должны зависеть от sim')
        if layer == 'sim' and t.parts[:2] == ('content', 'maps'):
            errors.append(f'{rel}: sim получает карту параметром')

print('\n'.join(errors) or 'Слои в порядке')
sys.exit(bool(errors))
