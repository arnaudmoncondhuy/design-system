import { Controller } from '@hotwired/stimulus';

/*
 * Fait du menu latéral un tiroir là où il n'y a pas de côté, et le réduit à ses icônes quand on
 * le demande.
 *
 * Le panneau est un `<dialog>` : `showModal()` apporte la couche supérieure, le voile, le piège
 * au clavier et la fermeture par Échap. Rien de tout cela n'est réécrit ici — ce comportement
 * ne fait que dire quand le menu est un tiroir, et l'ouvrir.
 *
 * Hors tiroir, le dialogue reste fermé et c'est la feuille de style qui l'affiche : une colonne
 * ordinaire, que rien n'annonce comme une fenêtre. Sans script, aucun `data-sidebar-mode` n'est posé
 * et le panneau s'affiche partout — visible et utilisable, ce qui est le pire cas acceptable.
 *
 * Le seuil est celui où la charpente rend sa seconde colonne.
 *
 * La réduction pose `data-sidebar-size` sur le menu et sur la charpente — la charpente pour la
 * largeur de sa colonne, le menu pour ce qu'il montre —, et l'écrit dans un cookie que le serveur
 * relit au chargement suivant. Elle prévient la page par l'évènement `sidebar:resize`, dont le
 * détail porte la taille choisie : une application qui range ce choix sur le compte connecté
 * l'écoute. Menu réduit, chaque lien reçoit son nom en infobulle.
 */
export default class extends Controller {
    static targets = ['toggle', 'panel', 'collapse', 'collapseLabel'];

    static values = {
        wide: { type: String, default: '(min-width: 60em)' },
        cookie: { type: String, default: 'sidebar' },
        collapseLabel: String,
        expandLabel: String,
    };

    connect() {
        this.wide = window.matchMedia(this.wideValue);
        this.follow = () => this.adapt(this.wide.matches);
        this.announce = () => this.setExpanded(this.panelTarget.open);

        /*
         * Un dialogue modal se ferme sur Échap, jamais sur un clic au-dehors : ce geste-là est à
         * écrire. Le voile étant peint par le dialogue lui-même, un clic dessus lui parvient —
         * ce sont donc les coordonnées, et non la cible, qui disent s'il est tombé dedans.
         */
        this.dismiss = (event) => {
            const boite = this.panelTarget.getBoundingClientRect();
            const dedans = event.clientX >= boite.left && event.clientX <= boite.right
                && event.clientY >= boite.top && event.clientY <= boite.bottom;

            if (!dedans) {
                this.panelTarget.close();
            }
        };

        this.wide.addEventListener('change', this.follow);
        this.panelTarget.addEventListener('close', this.announce);
        this.panelTarget.addEventListener('click', this.dismiss);
        this.follow();

        if (this.hasCollapseTarget) {
            this.collapseTarget.hidden = false;
            this.describe();
        }
    }

    disconnect() {
        this.wide.removeEventListener('change', this.follow);
        this.panelTarget.removeEventListener('close', this.announce);
        this.panelTarget.removeEventListener('click', this.dismiss);
    }

    toggle() {
        if (this.panelTarget.open) {
            this.panelTarget.close();
        } else {
            this.panelTarget.showModal();
        }

        this.announce();
    }

    /** Réduit le menu à ses icônes, ou lui rend ses noms. */
    resize() {
        const size = this.narrow ? 'wide' : 'narrow';

        this.element.dataset.sidebarSize = size;
        this.element.closest('.app-shell')?.setAttribute('data-sidebar-size', size);
        document.cookie = `${this.cookieValue}=${size}; path=/; max-age=31536000; SameSite=Lax`;

        this.describe();
        this.dispatch('resize', { detail: { size } });
    }

    get narrow() {
        return this.element.dataset.sidebarSize === 'narrow';
    }

    /**
     * Le bouton dit ce qu'il fera — son nom change, il ne se dit donc pas enfoncé. Chaque lien
     * reçoit son nom en infobulle, suivi de ce que compte son étiquette, tant que le menu ne le
     * montre plus. Seules les infobulles posées ici sont retirées : celles que le gabarit a
     * écrites restent.
     */
    describe() {
        const label = this.narrow ? this.expandLabelValue : this.collapseLabelValue;

        this.collapseTarget.dataset.tooltip = label;
        this.collapseTarget.dataset.tooltipSide = 'end';

        if (this.hasCollapseLabelTarget && label) {
            this.collapseLabelTarget.textContent = label;
        }

        for (const item of this.element.querySelectorAll('.app-nav-item')) {
            const title = item.querySelector('.app-nav-label')?.textContent.trim();
            const count = item.querySelector('.app-badge')?.textContent.replace(/\s+/g, ' ').trim();
            const name = title && count ? `${title} — ${count}` : title;

            if (this.narrow && name && !('tooltip' in item.dataset)) {
                item.dataset.tooltip = name;
                item.dataset.tooltipSide = 'end';
                item.dataset.sidebarTooltip = '';
            } else if (!this.narrow && 'sidebarTooltip' in item.dataset) {
                delete item.dataset.tooltip;
                delete item.dataset.tooltipSide;
                delete item.dataset.sidebarTooltip;
            }
        }
    }

    /** Tiroir sur un écran étroit, colonne ordinaire dès qu'il y a la place. */
    adapt(wide) {
        if (this.panelTarget.open) {
            this.panelTarget.close();
        }

        if (wide) {
            this.element.removeAttribute('data-sidebar-mode');
        } else {
            this.element.setAttribute('data-sidebar-mode', 'drawer');
        }
        this.setExpanded(wide);
    }

    /** L'attribut porte l'annonce ; l'état, lui, appartient au dialogue. */
    setExpanded(expanded) {
        if (this.hasToggleTarget) {
            this.toggleTarget.setAttribute('aria-expanded', String(expanded));
        }
    }
}
