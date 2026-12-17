"""Vérifie que les règles décidées pour le paquet tiennent toujours.

Chaque contrôle porte sa règle dans son nom et la redit quand il échoue : un changement qui la
contredit casse ce script, qui explique alors ce qui était convenu.

- `choix_du_theme_hors_de_la_vue` : le choix du thème ne reste pas affiché en permanence. Sur
  un écran étroit, il quitte l'en-tête pour le tiroir du menu ☰ ; une application le range
  où elle veut — un menu de compte, par exemple — en vidant le bloc `theme_picker`.
- `data_cols_est_un_plafond` : `data-cols` dit le nombre maximal de colonnes d'une grille,
  jamais plus, même sur un grand écran. Chaque colonne garde donc au moins sa part de la largeur.

Usage :  python3 qa/decisions.py
"""
import re, sys

LAYOUT = 'templates/layout.html.twig'
EXEMPLES = 'templates/examples/base.html.twig'
BASE = 'public/base.css'
COMPOSANTS = 'public/components.css'
SOURCES_DE_GRILLES = ['templates/styleguide.html.twig', 'README.md']

PICKER_EN_TETE = '.app-shell[data-layout="sidebar"] > .app-header > .app-theme-picker'
PICKER_TIROIR = '.app-sidebar-theme'


def lire(chemin):
    with open(chemin, encoding='utf-8') as f:
        return f.read()


def sans_commentaires(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)


def compact(texte):
    return re.sub(r'\s+', ' ', texte).strip()


def fermeture(css, ouvrante):
    prof = 0
    for i in range(ouvrante, len(css)):
        if css[i] == '{':
            prof += 1
        elif css[i] == '}':
            prof -= 1
            if prof == 0:
                return i
    return len(css) - 1


def medias(css, condition):
    """Le contenu des blocs `@media` dont la condition commence par `condition`."""
    for m in re.finditer(r'@media\s*\(\s*' + re.escape(condition) + r'[^{]*\{', css):
        debut = m.end() - 1
        yield css[debut + 1:fermeture(css, debut)]


def cache(bloc, selecteur):
    for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', bloc):
        if selecteur in [compact(s) for s in m.group(1).split(',')]:
            if re.search(r'display\s*:\s*none', m.group(2)):
                return True
    return False


def choix_du_theme_hors_de_la_vue():
    echecs = []
    layout = lire(LAYOUT)
    if not re.search(r"\{\{\s*block\('theme_picker'\)\s*\}\}", layout) \
            or 'app-sidebar-theme' not in layout:
        echecs.append(f"{LAYOUT} : le tiroir du menu ne reprend plus le bloc `theme_picker`.")
    if "theme_field_suffix" not in layout:
        echecs.append(f"{LAYOUT} : les champs du tiroir n'ont plus d'identifiant propre, ils "
                      "doubleraient ceux de l'en-tête.")

    css = sans_commentaires(lire(BASE))
    if not any(cache(b, PICKER_EN_TETE) for b in medias(css, 'max-width')):
        echecs.append(f"{BASE} : sur un écran étroit, l'en-tête garde le choix du thème.")
    if not any(cache(b, PICKER_TIROIR) for b in medias(css, 'min-width')):
        echecs.append(f"{BASE} : sur un grand écran, le tiroir montre le choix du thème en "
                      "double de l'en-tête.")

    exemples = lire(EXEMPLES)
    if not re.search(r'\{%\s*block theme_picker\s*%\}\s*\{%\s*endblock\s*%\}', exemples):
        echecs.append(f"{EXEMPLES} : les pages d'exemple affichent de nouveau le choix du thème "
                      "en permanence.")
    menu = exemples.find('app-menu-panel')
    controle = exemples.find("block('theme_control')")
    if menu < 0 or controle < menu:
        echecs.append(f"{EXEMPLES} : le choix du thème n'est plus rangé dans le menu du compte.")
    return echecs


def data_cols_est_un_plafond():
    echecs = []
    valeurs = set()
    for chemin in SOURCES_DE_GRILLES:
        valeurs |= set(re.findall(r'data-cols="(\d+)"', lire(chemin)))
    css = compact(sans_commentaires(lire(COMPOSANTS)))
    for n in sorted(valeurs, key=int):
        m = re.search(r'\.app-grid\[data-cols="' + n + r'"\]\s*\{([^}]*)\}', css)
        if not m:
            echecs.append(f'data-cols="{n}" est employé, mais aucune règle ne le plafonne.')
            continue
        colonnes = re.search(r'grid-template-columns\s*:\s*([^;]+)', m.group(1))
        n_int = int(n)
        ecarts = 'var(--app-space-lg)' if n_int == 2 else f'var(--app-space-lg) * {n_int - 1}'
        part = f'calc((100% - {ecarts}) / {n_int})'
        if not colonnes or 'auto-fit' not in colonnes.group(1) or part not in colonnes.group(1):
            echecs.append(f'data-cols="{n}" : chaque colonne ne garde plus au moins {part} ; '
                          'un grand écran y mettrait plus de colonnes que demandé.')
    return echecs


REGLES = [
    (choix_du_theme_hors_de_la_vue,
     "Le choix du thème ne reste pas affiché en permanence : sur téléphone il passe dans le "
     "tiroir du menu, et une application le range dans un menu de compte."),
    (data_cols_est_un_plafond,
     "`data-cols` dit le nombre maximal de colonnes, jamais plus, même sur un grand écran."),
]


def main():
    total = 0
    for controle, regle in REGLES:
        echecs = controle()
        if echecs:
            total += len(echecs)
            print(f'✘ {controle.__name__} — règle : {regle}')
            for e in echecs:
                print(f'    {e}')
        else:
            print(f'✔ {controle.__name__}')
    return 1 if total else 0


if __name__ == '__main__':
    sys.exit(main())
