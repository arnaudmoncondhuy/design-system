"""Vérifie que chaque fichier de traduction se lit.

Un deux-points de trop dans une valeur sans guillemets, ou une clé écrite deux fois, et Symfony
refuse le fichier entier : l'application ne démarre plus, alors que rien d'autre dans la
routine ne lit ces fichiers.

Usage :  python3 qa/translations.py
"""
import glob, sys

try:
    import yaml
except ImportError:
    print('⚠ PyYAML absent : traductions non vérifiées.')
    sys.exit(0)


class SansDoublon(yaml.SafeLoader):
    """Refuse une clé répétée, comme Symfony, là où PyYAML garderait la dernière."""


def mapping(loader, node, deep=False):
    vues = set()
    for cle, _ in node.value:
        valeur = loader.construct_object(cle, deep=deep)
        if valeur in vues:
            raise yaml.MarkedYAMLError('dans une table', node.start_mark,
                                       f'clé « {valeur} » écrite deux fois', cle.start_mark)
        vues.add(valeur)
    return loader.construct_mapping(node, deep)


SansDoublon.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, mapping)


def main():
    fichiers = sorted(glob.glob('translations/*.yaml') + glob.glob('translations/*.yml'))
    echecs = 0
    for chemin in fichiers:
        try:
            with open(chemin, encoding='utf-8') as f:
                yaml.load(f, Loader=SansDoublon)
        except yaml.YAMLError as e:
            echecs += 1
            print(f'✘ {chemin} :\n{e}')
    print(f'{len(fichiers)} fichier(s) lu(s), {echecs} illisible(s).')
    return 1 if echecs else 0


if __name__ == '__main__':
    sys.exit(main())
