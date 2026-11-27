import hashlib
import os
import sys


def agg(root):
    h = hashlib.md5()
    files = []
    for dp, _, fns in os.walk(root):
        for fn in fns:
            p = os.path.join(dp, fn)
            files.append((os.path.relpath(p, root).replace(os.sep, '/'), p))
    for rel, p in sorted(files):
        h.update(rel.encode())
        with open(p, 'rb') as f:
            h.update(f.read())
    return h.hexdigest(), len(files)


if __name__ == '__main__':
    root = sys.argv[1] if len(sys.argv) > 1 else 'dist'
    digest, n = agg(root)
    print('聚合 md5 = %s  文件数 = %d' % (digest, n))
