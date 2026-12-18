"""Lit des feuilles de jetons, y découvre les palettes, résout les alias et les light-dark(),
et mesure chaque paire dans chacune. Aucune valeur n'est recopiée, aucune palette n'est connue
d'avance : ce que ce script juge est ce que le navigateur voit.

Sans argument, il lit les feuilles du paquet. Pour y joindre celles d'une application :

    python3 qa/contrast.py public/tokens.css public/themes/*.css chemin/vers/assets/styles/themes/*.css
"""
import glob, math, re, sys

def lum(h):
    h = h.lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

def ratio(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)

def sans_commentaires(css):
    """Un bloc montré en exemple dans un commentaire n'est pas une palette."""
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)

def fermeture(css, ouvrante):
    prof = 0
    for i in range(ouvrante, len(css)):
        if css[i] == '{': prof += 1
        elif css[i] == '}':
            prof -= 1
            if prof == 0: return i
    return len(css) - 1

def regles(css):
    """Rend (sélecteur, déclarations) pour chaque règle, en descendant dans les at-rules."""
    out, debut, i = [], 0, 0
    while i < len(css):
        if css[i] == '{':
            prelude, fin = css[debut:i].strip(), fermeture(css, i)
            corps = css[i+1:fin]
            out.extend(regles(corps)) if prelude.startswith('@') else out.append((prelude, corps))
            i, debut = fin, fin + 1
        i += 1
    return out

def declarations(corps):
    return {m.group(1): m.group(2).strip()
            for m in re.finditer(r'([-\w]+)\s*:\s*([^;]+)', corps)}

def split_top(s):
    """Coupe sur la virgule de premier niveau, en ignorant celles des parenthèses imbriquées."""
    prof, out, cur = 0, [], ''
    for ch in s:
        if ch == '(': prof += 1
        elif ch == ')': prof -= 1
        if ch == ',' and prof == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    out.append(cur)
    return [p.strip() for p in out]

feuilles = sys.argv[1:] or ['public/tokens.css', *sorted(glob.glob('public/themes/*.css'))]
css = sans_commentaires('\n'.join(open(f).read() for f in feuilles))

BASE, PALETTES = {}, {}
for prelude, corps in regles(css):
    decl = declarations(corps)
    for selecteur in (s.strip() for s in prelude.split(',')):
        if selecteur == ':root':
            BASE.update(decl)
        elif m := re.fullmatch(r'\[data-theme="([\w-]+)"\]', selecteur):
            PALETTES.setdefault(m.group(1), {}).update(decl)

def resoudre(nom, palette, cote, vu=None):
    """Rend les couleurs qu'un jeton peut prendre : une seule, ou tous les arrêts d'un dégradé.

    Un fond en dégradé porte du texte sur toute sa longueur : chacun de ses arrêts est un fond,
    et c'est le pire d'entre eux qui décide."""
    vu = vu or set()
    if nom in vu: sys.exit(f'boucle sur {nom}')
    vu.add(nom)
    src = palette if nom in palette else BASE
    if nom not in src: sys.exit(f'jeton introuvable : {nom}')
    v = src[nom]
    if v.startswith('#'): return [v]
    m = re.fullmatch(r'var\((--app-[\w-]+)\)', v)
    if m: return resoudre(m.group(1), palette, cote, vu)
    m = re.fullmatch(r'light-dark\((.*)\)', v, re.S)
    if m:
        part = split_top(m.group(1))[0 if cote == 'clair' else 1]
        mv = re.fullmatch(r'var\((--app-[\w-]+)\)', part)
        return resoudre(mv.group(1), palette, cote, vu) if mv else [part]
    if 'gradient(' in v:
        # Un arrêt peut être un light-dark() : on n'en garde que le côté mesuré.
        cote_idx = 0 if cote == 'clair' else 1
        v = re.sub(r'light-dark\(((?:[^()]|\([^()]*\))*)\)', lambda m: split_top(m.group(1))[cote_idx], v)
        arrets = []
        for m in re.finditer(r'var\((--app-[\w-]+)\)|(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\b', v):
            arrets += resoudre(m.group(1), palette, cote, set(vu)) if m.group(1) else [m.group(2)]
        if not arrets: sys.exit(f'dégradé sans arrêt lisible pour {nom} : {v}')
        return arrets
    sys.exit(f'valeur non résolue pour {nom} : {v}')

TONS = ['neutral', 'accent', 'success', 'warning', 'danger', 'info']

# Ce qui ne dépend d'aucun ton.
PAIRS = [
 ('texte courant / page',   'ink',         'bg',           4.5),
 ('texte courant / carte',  'ink',         'surface',      4.5),
 ('texte atténué / page',   'ink-soft',    'bg',           4.5),
 ('texte atténué / carte',  'ink-soft',    'surface',      4.5),
 ('texte estompé / page',   'ink-muted',   'bg',           4.5),
 ('texte estompé / carte',  'ink-muted',   'surface',      4.5),
 ('entête de table',        'ink-soft',    'raised',       4.5),
 ('bord de champ / carte',  'line-control','surface',      3.0),
 ('bord de champ / page',   'line-control','bg',           3.0),
 ('bord de champ / relevé', 'line-control','raised',       3.0),
 # Décoratif sur une palette ordinaire : c'est le fond teinté qui donne sa forme à l'étiquette,
 # et le texte qui porte le sens. Le filet ne devient structurant que là où une palette relève
 # son seuil, parce qu'elle a renoncé aux fonds teintés — d'où la réserve.
 ('filet d\'étiquette',     'line',        'raised',       3.0, 'renforce'),
 # Le menu latéral a ses couleurs à lui : ce qui s'y lit se mesure sur son fond, et non sur
 # celui de la page.
 ('menu : lien',            'sidebar-ink',        'sidebar-bg',      4.5),
 ('menu : marque',          'sidebar-ink-strong', 'sidebar-bg',      4.5),
 ('menu : texte discret',   'sidebar-ink-muted',  'sidebar-bg',      4.5),
 ('estompé / relief',       'ink-muted',          'raised',          4.5),
 # La bulle de l'autre côté d'une conversation porte un texte courant sur le fond en relief.
 ('texte courant / relief', 'ink',                'raised',          4.5),
 # L'infobulle est un texte comme un autre, sur un fond qui n'est pas celui de la page.
 ('infobulle',              'tooltip-ink',        'tooltip-bg',      4.5),
 ('estompé / survol',       'ink-muted',          'hover',           4.5),
 # La ligne retenue d'un tableau garde ses textes, sur le fond discret de l'accent.
 ('ligne retenue : texte',  'ink',                'accent-soft',     4.5),
 ('ligne retenue : atténué','ink-soft',           'accent-soft',     4.5),
 ('ligne retenue : estompé','ink-muted',          'accent-soft',     4.5),
 ('menu : lien survolé',    'sidebar-ink-strong', 'sidebar-hover',   4.5),
 ('menu : page en cours',   'sidebar-current-ink','sidebar-current', 4.5),
 # Une palette peut poser les blocs sur un fond à eux, et la barre du haut comme la barre
 # d'onglets sur un autre : ce qui s'y lit se mesure sur chacun.
 ('texte courant / bloc',   'ink',          'card-bg',     4.5),
 ('texte atténué / bloc',   'ink-soft',     'card-bg',     4.5),
 ('texte estompé / bloc',   'ink-muted',    'card-bg',     4.5),
 ('bord de champ / bloc',   'line-control', 'card-bg',     3.0),
 ('barre du haut : texte',  'ink',          'header-bg',   4.5),
 ('barre du haut : discret','ink-soft',     'header-bg',   4.5),
 ('onglet en cours',        'accent-ink',   'header-bg',   4.5),
 # L'aplat de l'action principale peut différer de l'accent — un dégradé, par exemple.
 # Une barre de graphique est une forme qui porte une valeur : le seuil d'un objet graphique,
 # sur la carte comme sur le bloc qui l'accueille.
 ('barre de graphique / carte', 'accent-fill', 'surface',         3.0),
 ('barre de graphique / bloc',  'accent-fill', 'card-bg',         3.0),
 ('action principale',          'on-accent', 'accent-fill',       4.5),
 ('action principale survolée', 'on-accent', 'accent-fill-hover', 4.5),
]

# Les couleurs décoratives portent des initiales : du texte, donc le seuil du texte.
for n in range(1, 7):
    PAIRS.append((f'couleur {n} : pastille', f'on-hue-{n}', f'hue-{n}', 4.5))

# Ce que la grammaire permet de composer, pour chacun des six tons. Chaque ligne est une
# combinaison qu'un écran peut afficher : plein, plein survolé, bordé ou discret sur une carte
# puis sur la page, discret survolé, étiquette. Aucune n'est mesurée par estimation — ce sont
# les jetons de la palette lue qui répondent.
for ton in TONS:
    PAIRS += [
        (f'{ton} : plein',            f'on-{ton}',    ton,             4.5),
        (f'{ton} : plein survolé',    f'on-{ton}',    f'{ton}-hover',  4.5),
        (f'{ton} : trait / carte',    ton,            'surface',       4.5),
        (f'{ton} : trait / page',     ton,            'bg',            4.5),
        (f'{ton} : trait / relief',   ton,            'raised',        4.5),
        (f'{ton} : trait / teinté',   ton,            f'{ton}-soft',   4.5),
        (f'{ton} : trait / bloc',     ton,            'card-bg',       4.5),
        (f'{ton} : étiquette',        f'{ton}-ink',   f'{ton}-soft',   4.5),
        (f'{ton} : étiquette, ligne retenue', f'{ton}-ink', 'surface',  4.5),
    ]

# Sans attribut sur <html>, `color-scheme: light dark` laisse le système trancher : les deux
# issues se mesurent. Chaque palette déclarée se mesure ensuite pour elle-même, du côté de
# light-dark() que son propre `color-scheme` fige.
MESURES = [('sans attribut, système clair', {}, 'clair', 4.5),
           ('sans attribut, système sombre', {}, 'sombre', 4.5)]

# Une palette qui fige son `color-scheme` se mesure du côté qu'elle fige ; une palette qui le
# laisse à `light dark` suit le système, et se mesure des deux côtés.
for nom, palette in PALETTES.items():
    seuil = float(palette.get('--app-theme-ratio', 4.5))
    schema = palette.get('color-scheme', 'light dark').split()
    if schema == ['dark']:
        MESURES.append((nom, palette, 'sombre', seuil))
    elif schema == ['light']:
        MESURES.append((nom, palette, 'clair', seuil))
    else:
        MESURES.append((f'{nom}, système clair', palette, 'clair', seuil))
        MESURES.append((f'{nom}, système sombre', palette, 'sombre', seuil))

def lab(h):
    """La couleur dans l'espace CIELAB (illuminant D65), où les écarts suivent l'œil."""
    h = h.lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    r, g, b = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    fx, fy, fz = f(x), f(y), f(z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)

def ecart(a, b):
    """L'écart CIEDE2000 entre deux couleurs : autour de 2, l'œil hésite ; au-delà de 20, il
    ne confond plus."""
    L1, a1, b1 = lab(a); L2, a2, b2 = lab(b)
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2)
    Cm = (C1 + C2) / 2
    G = 0.5 * (1 - math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)))
    a1p, a2p = a1 * (1 + G), a2 * (1 + G)
    C1p, C2p = math.hypot(a1p, b1), math.hypot(a2p, b2)
    h1p = math.degrees(math.atan2(b1, a1p)) % 360
    h2p = math.degrees(math.atan2(b2, a2p)) % 360
    dLp, dCp = L2 - L1, C2p - C1p
    dh = h2p - h1p
    if C1p * C2p == 0: dh = 0
    elif dh > 180: dh -= 360
    elif dh < -180: dh += 360
    dHp = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dh / 2))
    Lm, Cmp = (L1 + L2) / 2, (C1p + C2p) / 2
    hm = h1p + h2p
    if C1p * C2p != 0:
        hm = (h1p + h2p + 360) / 2 if abs(h1p - h2p) > 180 else (h1p + h2p) / 2
    T = (1 - 0.17 * math.cos(math.radians(hm - 30)) + 0.24 * math.cos(math.radians(2 * hm))
         + 0.32 * math.cos(math.radians(3 * hm + 6)) - 0.20 * math.cos(math.radians(4 * hm - 63)))
    Sl = 1 + 0.015 * (Lm - 50) ** 2 / math.sqrt(20 + (Lm - 50) ** 2)
    Sc, Sh = 1 + 0.045 * Cmp, 1 + 0.015 * Cmp * T
    Rt = (-2 * math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7))
          * math.sin(math.radians(60 * math.exp(-((hm - 275) / 25) ** 2))))
    return math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2
                     + Rt * (dCp / Sc) * (dHp / Sh))

# Ce qui alerte ne se confond avec rien. L'accent et les couleurs décoratives se tiennent à
# distance des trois tons qui signalent — succès, attention, danger —, en aplat comme en fond
# teinté : sans quoi un bouton qui enregistre a l'air de supprimer, et un avatar a l'air d'une
# alerte. L'information, qui ne presse jamais, n'est pas comptée.
# Les couleurs décoratives sont six sur un même cercle : elles ne peuvent pas toutes se tenir aussi
# loin que l'accent, et le ton l'emporte de toute façon quand les deux se croisent. Elles gardent
# seulement un écart que l'œil ne manque pas. Une palette qui renonce aux fonds teintés — celle
# de la basse vision — n'a pas de teinte à comparer.
SIGNAUX = ['success', 'warning', 'danger']
ECART_ACCENT, ECART_TEINTE, ECART_DECOR = 20, 8, 10
DISTINCTIONS = []
for signal in SIGNAUX:
    DISTINCTIONS.append((f'accent ≠ {signal}', 'accent', signal, ECART_ACCENT))
    DISTINCTIONS.append((f'accent ≠ {signal}, teinté', 'accent-soft', f'{signal}-soft', ECART_TEINTE, 'teinte'))
    for n in range(1, 7):
        DISTINCTIONS.append((f'couleur {n} ≠ {signal}', f'hue-{n}', signal, ECART_DECOR))

fautes = 0
for nom, palette, cote, seuil in MESURES:
    renforce = seuil > 4.5
    print(f"\n=== {nom}{f'  (seuil texte porté à {seuil:g}:1)' if renforce else ''} ===")
    pire = 99
    for label, fg, bg, need, *reserve in PAIRS:
        if reserve and not renforce:
            continue
        if renforce and need == 4.5:
            need = seuil
        encres = resoudre(f'--app-{fg}', palette, cote)
        fonds = resoudre(f'--app-{bg}', palette, cote)
        r = min(ratio(encre, fond) for encre in encres for fond in fonds)
        pire = min(pire, r / need)
        if r < need: fautes += 1
        print(f"  {'OK ' if r >= need else 'NON'} {r:6.2f} : {need}   {label}")
    print(f"  marge la plus faible : ×{pire:.2f}")
    for label, x, y, need, *teinte in DISTINCTIONS:
        if teinte and renforce:
            continue
        d = min(ecart(u, v) for u in resoudre(f'--app-{x}', palette, cote)
                for v in resoudre(f'--app-{y}', palette, cote))
        if d < need: fautes += 1
        if d < need or '-v' in sys.argv[1:2]:
            print(f"  {'OK ' if d >= need else 'NON'} {d:6.1f} : ΔE {need}   {label}")
print(f"\n{fautes} paire(s) sous le seuil, sur {len(MESURES)} palette(s).")
sys.exit(1 if fautes else 0)
