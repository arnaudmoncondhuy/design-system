"""Une palette change l'allure des blocs, jamais leur ordre ni leur présence.

Une palette peut faire flotter le menu, ôter le cadre des cartes, grossir le titre ou serrer les
blocs. Elle ne peut ni déplacer une zone, ni en cacher une : c'est l'affaire des écrans. Ce
script le vérifie sur chaque feuille de palette :

- elle ne contient que des `@font-face` et des règles `[data-theme="…"]` ;
- une règle de palette ne déclare que des jetons `--app-*` et son `color-scheme` — aucune
  propriété du navigateur (`display`, `order`, `grid-*`…) n'y entre ;
- le nom de la palette est celui de son fichier : la déclaration et la peinture sont le même
  fichier ;
- les jetons qui donnent sa place à une zone gardent une taille : une largeur de menu nulle
  ferait disparaître le menu sans le dire ;
- une palette livrée par le paquet change aussi la forme, pas seulement les couleurs : elle
  déclare au moins trois jetons d'allure (rayons, densité, cadres, titre, menu, barre du haut).
  Deux palettes qui ne diffèrent que par leur accent se ressemblent trop pour mériter chacune
  une place dans le menu. Seule une palette à contraste renforcé en est dispensée : son rôle
  est la lisibilité, pas l'allure. Cette vérification ne vaut pas pour les palettes d'une
  application passées en argument.

Sans argument, il lit les palettes du paquet. Pour y joindre celles d'une application :

    python3 qa/themes.py public/themes/*.css chemin/vers/assets/styles/themes/*.css
"""
import glob, os, re, sys

ZONES = ['sidebar-width', 'sidebar-narrow', 'topbar-height', 'tabbar-height', 'content-width',
         'content-narrow', 'touch']
FORME = ['radius', 'radius-ui', 'gap', 'card-bg', 'card-padding', 'line-width', 'title-size',
         'title-weight', 'title-tracking', 'sidebar-inset', 'sidebar-radius', 'header-bg',
         'header-line']
FORME_MINIMUM = 3
NULLES = re.compile(r'^(0|0px|0rem|0em|0%|none|auto)$')


def sans_commentaires(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)


def blocs(css):
    """Rend (prélude, corps) pour chaque bloc de premier niveau."""
    out, debut, prof = [], 0, 0
    for i, ch in enumerate(css):
        if ch == '{':
            if prof == 0:
                prelude, ouverture = css[debut:i].strip(), i
            prof += 1
        elif ch == '}':
            prof -= 1
            if prof == 0:
                out.append((prelude, css[ouverture + 1:i]))
                debut = i + 1
    if css[debut:].strip():
        out.append((css[debut:].strip(), None))
    return out


fautes = []
paquet = not sys.argv[1:]
feuilles = sys.argv[1:] or sorted(glob.glob('public/themes/*.css'))
for feuille in feuilles:
    attendu = os.path.splitext(os.path.basename(feuille))[0]
    vus = set()
    jetons = set()
    for prelude, corps in blocs(sans_commentaires(open(feuille).read())):
        if corps is None:
            fautes.append(f'{feuille} : texte hors de tout bloc « {prelude[:40]} »')
            continue
        if prelude == '@font-face':
            continue
        m = re.fullmatch(r'\[data-theme="([\w-]+)"\]', prelude)
        if not m:
            fautes.append(f'{feuille} : règle étrangère à une palette « {prelude[:60]} »')
            continue
        if m.group(1) != attendu:
            fautes.append(f'{feuille} : la palette s\'appelle « {m.group(1)} », le fichier « {attendu} »')
        vus.add(m.group(1))
        if '{' in corps:
            fautes.append(f'{feuille} : une règle imbriquée dans la palette')
        for decl in filter(None, (d.strip() for d in corps.split(';'))):
            nom, _, valeur = decl.partition(':')
            nom, valeur = nom.strip(), valeur.strip()
            if nom == 'color-scheme':
                continue
            jetons.add(nom[len('--app-'):])
            if not nom.startswith('--app-'):
                fautes.append(f'{feuille} : « {nom} » n\'est pas un jeton — une palette ne déclare que des alias')
            elif nom[len('--app-'):] in ZONES and NULLES.match(valeur):
                fautes.append(f'{feuille} : {nom} vaut « {valeur} » — une zone ne disparaît pas par une palette')
    if not vus:
        fautes.append(f'{feuille} : aucune palette déclarée')
    forme = jetons & set(FORME)
    if paquet and 'theme-ratio' not in jetons and len(forme) < FORME_MINIMUM:
        fautes.append(f'{feuille} : {len(forme)} jeton(s) d\'allure sur {FORME_MINIMUM} — une palette '
                      'du paquet change la forme, pas seulement les couleurs')

for faute in fautes:
    print(f'✘ {faute}')
print(f'{len(feuilles)} palette(s) lue(s), {len(fautes)} faute(s).')
sys.exit(1 if fautes else 0)
