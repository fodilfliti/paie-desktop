import struct

path = r'C:\Users\lemsa\Documents\wilaya\paie\Paie_old\paie_sources\QRIRG_pas.dfm'
data = open(path, 'rb').read()

pairs = [
    ('TQRImage', 'QRImage1'),
    ('TQRExpr', 'QRExpr4'),
    ('TQRExpr', 'QRExpr1'),
    ('TQRExpr', 'QRExpr2'),
    ('TQRExpr', 'QRExpr3'),
    ('TQRExpr', 'QRExpr5'),
    ('TQRExpr', 'QRExpr11'),
    ('TQRLabel', 'dateLabel'),
    ('TQRLabel', 'mandat'),
    ('TQRLabel', 'QRLabel3'),
    ('TQRLabel', 'QRLabel23'),
    ('TQRLabel', 'QRLabel1'),
    ('TQRLabel', 'QRLabel2'),
    ('TQRLabel', 'QRLabel4'),
    ('TQRLabel', 'QRLabel5'),
    ('TQRLabel', 'QRLabel6'),
    ('TQRLabel', 'QRLabel7'),
    ('TQRLabel', 'QRLabel8'),
    ('TQRLabel', 'QRLabel9'),
]


def marker(cls: str, obj: str) -> bytes:
    return bytes([len(cls)]) + cls.encode() + bytes([len(obj)]) + obj.encode()


def read_block(pos: int):
    block = data[pos : pos + 1200]

    def pi(prop: str):
        bp = prop.encode()
        i = 0
        while True:
            i = block.find(bp, i)
            if i < 0:
                return None
            if i > 0 and block[i - 1] == len(bp):
                t = block[i + len(bp)]
                if t == 2:
                    return struct.unpack_from('<H', block, i + len(bp) + 1)[0]
                if t == 3:
                    j = i + len(bp) + 1
                    val = 0
                    shift = 0
                    while j < len(block):
                        b = block[j]
                        val |= (b & 0x7F) << shift
                        j += 1
                        if b < 0x80:
                            break
                        shift += 7
                    return val
            i += 1

    exp = None
    key = b'Expression'
    ei = block.find(key)
    if ei > 0 and block[ei - 1] == len(key) and block[ei + len(key)] in (6, 7):
        ln = block[ei + len(key) + 1]
        exp = block[ei + len(key) + 2 : ei + len(key) + 2 + ln].decode('latin1', 'replace')
    return pi('Left'), pi('Top'), pi('Width'), pi('Height'), exp


W, H = 985, 721
print('PAGE', W, H)
for cls, obj in pairs:
    m = marker(cls, obj)
    p = data.find(m)
    if p < 0:
        print('MISSING', obj)
        continue
    l, t, w, h, exp = read_block(p + len(m))
    pct = f"{100*l/W:.2f},{100*t/H:.2f},{100*w/W:.2f},{100*h/H:.2f}"
    print(f"{obj:12} L={l:4} T={t:4} W={w:4} H={h:4} pct={pct}  {exp or ''}")
