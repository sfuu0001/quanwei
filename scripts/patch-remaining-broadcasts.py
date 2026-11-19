"""
批量补齐剩余域的实时广播（2026-11-09）

App 层已有 applyGenericDomainPayload 统一落地，因此这里只需在写入点加一行广播。
规则：(storageKey, domain, payloadKey)
"""
import re
import os

ROOT = 'C:/Users/Public/wb-p0-ws/src'

# (storageKey, domain, payloadKey)
RULES = [
    ('obsidian_loss_records', 'inventory', 'loss'),
    ('obsidian_processing_loss_records', 'inventory', 'processingLoss'),
    ('obsidian_shift_records', 'shifts', 'shifts'),
    ('obsidian_shift_reservations', 'shifts', 'reservations'),
    ('obsidian_merchant_held_orders', 'shifts', 'heldOrders'),
    ('obsidian_payment_rules', 'payment', 'rules'),
    ('obsidian_merchant_payment_channels', 'payment', 'channels'),
    ('obsidian_sku_params', 'sku', 'params'),
    ('obsidian_staff_members', 'members', 'staff'),
    ('obsidian_autoprint_watcher_baseline_v1', 'printer', 'baseline'),
]

IMPORT_LINE = "import { publishDomainChange } from '../../utils/realtimeSync';"
IMPORT_RE = re.compile(r"import \{ publishDomainChange[^}]*\} from '[^']*realtimeSync';")


def find_files(root):
    out = []
    for dirpath, _, names in os.walk(root):
        if 'node_modules' in dirpath:
            continue
        for n in names:
            if n.endswith(('.ts', '.tsx')):
                out.append(os.path.join(dirpath, n))
    return out


def rel_import_path(file_path):
    """计算到 src/utils/realtimeSync 的相对路径"""
    src_dir = os.path.join(ROOT).replace('\\', '/')
    fp = file_path.replace('\\', '/')
    depth = fp[len(src_dir):].strip('/').count('/')
    return '../' * depth + 'utils/realtimeSync'


def main():
    files = find_files(ROOT)
    stats = []
    for key, domain, pkey in RULES:
        patched = 0
        for f in files:
            try:
                s = open(f, encoding='utf-8').read()
            except Exception:
                continue
            # 匹配 safeSetStorage('key', VAR) 或 safeSetStorage("key", VAR)
            pat = re.compile(r"safeSetStorage\(\s*['\"]" + re.escape(key) + r"['\"]\s*,\s*([A-Za-z_$][\w$]*)\s*\)")
            m = pat.search(s)
            if not m:
                continue
            var = m.group(1)
            # 已经广播过就跳过（同一行后面有 publishDomainChange）
            line_end = s.find('\n', m.end())
            tail = s[m.end():line_end + 1] if line_end > 0 else ''
            if 'publishDomainChange' in tail:
                continue
            indent = ' ' * (len(s[:m.start()].split('\n')[-1]) - len(s[:m.start()].split('\n')[-1].lstrip()))
            ins = f"\n{indent}publishDomainChange('{domain}', {{ {pkey}: {var} }});"
            s = s[:m.end()] + ins + s[m.end():]
            # 补导入
            if 'publishDomainChange' not in s.split('\n\n')[0] and not IMPORT_RE.search(s):
                rel = rel_import_path(f)
                anchor = re.search(r"^import React[^;]*;\s*$", s, re.M)
                if anchor:
                    s = s[:anchor.end()] + f"\nimport {{ publishDomainChange }} from '{rel}/realtimeSync';" + s[anchor.end():]
                else:
                    first_import = re.search(r"^import [^;]*;\s*$", s, re.M)
                    if first_import:
                        s = s[:first_import.end()] + f"\nimport {{ publishDomainChange }} from '{rel}/realtimeSync';" + s[first_import.end():]
            open(f, 'w', encoding='utf-8').write(s)
            patched += 1
            print(f'  ✓ {os.path.relpath(f, ROOT)} :: {key} -> {domain}.{pkey}')
        stats.append((key, domain, patched))

    print('\n=== 汇总 ===')
    for key, domain, n in stats:
        print(f'  {key:48s} {domain:10s} {n} 处')


if __name__ == '__main__':
    main()
