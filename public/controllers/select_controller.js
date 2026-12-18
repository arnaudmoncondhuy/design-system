import { Controller } from '@hotwired/stimulus';

/*
 * Coche plusieurs lignes d'une liste pour agir sur toutes d'un coup.
 *
 * Posé sur ce qui contient la liste et ses boutons, d'ordinaire le formulaire qui les envoie. Les
 * cases des lignes sont les cibles `item` ; la case `all`, en tête, les coche ou les décoche
 * toutes, et se montre à moitié cochée quand une partie seulement l'est. Les boutons `action`
 * restent grisés tant qu'aucune ligne n'est cochée, et la cible `count` dit combien le sont.
 *
 * La case `all` reste cachée tant que le comportement ne l'a pas découverte : sans lui, elle ne
 * cocherait rien. Les boutons, eux, restent actifs sans script — c'est alors au serveur de dire
 * qu'aucune ligne n'a été cochée.
 */
export default class extends Controller {
    static targets = ['all', 'item', 'action', 'count'];

    connect() {
        this.allTargets.forEach((all) => {
            all.hidden = false;
        });
        this.refresh();
    }

    itemTargetConnected() {
        this.refresh();
    }

    itemTargetDisconnected() {
        this.refresh();
    }

    toggleAll(event) {
        this.itemTargets.forEach((item) => {
            item.checked = event.currentTarget.checked;
        });
        this.refresh();
    }

    refresh() {
        const total = this.itemTargets.length;
        const checked = this.itemTargets.filter((item) => item.checked).length;

        this.allTargets.forEach((all) => {
            all.checked = total > 0 && checked === total;
            all.indeterminate = checked > 0 && checked < total;
        });
        this.actionTargets.forEach((action) => {
            action.disabled = checked === 0;
        });
        this.countTargets.forEach((count) => {
            count.textContent = String(checked);
        });
    }
}
