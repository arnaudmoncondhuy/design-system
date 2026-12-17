import { Controller } from '@hotwired/stimulus';

/*
 * Les infobulles : un mot posé près d'un élément qui n'en a pas la place — un bouton réduit à
 * son icône, un lien du menu replié.
 *
 * Le gabarit pose ce comportement une fois, sur la page entière. Tout élément qui porte
 * `data-tooltip` y reçoit sa bulle, avec le texte de l'attribut : au survol de la souris, après un
 * court délai, et dès qu'il reçoit le focus au clavier. Échap, un clic, le défilement ou le départ
 * du pointeur la retirent. Au toucher, rien ne s'ouvre : un appui déclenche déjà l'élément.
 *
 * La bulle se pose au-dessus de l'élément, ou dessous s'il n'y a pas la place, et ne sort jamais
 * de la fenêtre. `data-tooltip-side="end"` la pose à côté, après l'élément : c'est la place des
 * liens d'une colonne. Dans une fenêtre modale ouverte, elle naît dans la fenêtre, faute de quoi
 * la fenêtre la recouvrirait.
 *
 * Un autre comportement peut montrer ou retirer la bulle d'un élément en y déclenchant
 * l'événement `tooltip:show` ou `tooltip:hide` : c'est ainsi qu'un bouton dit « Copié ».
 *
 * Le texte ne remplace pas le nom de l'élément : un bouton d'icône garde son libellé caché, que
 * le lecteur d'écran lit. La bulle ne lui est rattachée par `aria-describedby` que lorsqu'elle
 * dit autre chose que ce nom.
 */
export default class extends Controller {
    static values = { delay: { type: Number, default: 400 } };

    connect() {
        this.over = (event) => {
            if (event.pointerType === 'touch') {
                return;
            }

            const target = event.target.closest?.('[data-tooltip]');

            if (target && target !== this.current) {
                clearTimeout(this.timer);
                const wait = this.recently ? 0 : this.delayValue;
                this.timer = setTimeout(() => this.show(target), wait);
            }
        };

        this.out = (event) => {
            const target = event.target.closest?.('[data-tooltip]');

            if (target && !target.contains(event.relatedTarget) && target !== document.activeElement) {
                clearTimeout(this.timer);
                this.hide();
            }
        };

        this.focus = (event) => {
            const target = event.target.closest?.('[data-tooltip]');

            if (target && target.matches(':focus-visible')) {
                this.show(target);
            }
        };

        this.blur = (event) => {
            if (event.target.closest?.('[data-tooltip]') === this.current) {
                this.hide();
            }
        };

        this.dismiss = () => {
            clearTimeout(this.timer);
            this.hide();
        };

        this.request = (event) => {
            const target = event.target.closest?.('[data-tooltip]');

            if (event.type === 'tooltip:show' && target) {
                clearTimeout(this.timer);
                this.show(target);
            } else if (event.type === 'tooltip:hide' && target === this.current) {
                this.hide();
            }
        };

        this.escape = (event) => {
            if (event.key === 'Escape' && this.current) {
                this.dismiss();
            }
        };

        this.element.addEventListener('pointerover', this.over);
        this.element.addEventListener('pointerout', this.out);
        this.element.addEventListener('focusin', this.focus);
        this.element.addEventListener('focusout', this.blur);
        this.element.addEventListener('pointerdown', this.dismiss);
        this.element.addEventListener('tooltip:show', this.request);
        this.element.addEventListener('tooltip:hide', this.request);
        document.addEventListener('keydown', this.escape);
        document.addEventListener('scroll', this.dismiss, { capture: true, passive: true });
        document.addEventListener('turbo:before-cache', this.dismiss);
    }

    disconnect() {
        this.dismiss();
        this.element.removeEventListener('pointerover', this.over);
        this.element.removeEventListener('pointerout', this.out);
        this.element.removeEventListener('focusin', this.focus);
        this.element.removeEventListener('focusout', this.blur);
        this.element.removeEventListener('pointerdown', this.dismiss);
        this.element.removeEventListener('tooltip:show', this.request);
        this.element.removeEventListener('tooltip:hide', this.request);
        document.removeEventListener('keydown', this.escape);
        document.removeEventListener('scroll', this.dismiss, { capture: true });
        document.removeEventListener('turbo:before-cache', this.dismiss);
        this.bubble?.remove();
    }

    show(target) {
        const text = target.dataset.tooltip?.trim();

        if (!text || !target.isConnected) {
            return;
        }

        this.hide();

        const bubble = this.ensureBubble();
        bubble.textContent = text;
        (target.closest('dialog[open]') ?? document.body).append(bubble);
        bubble.hidden = false;
        this.place(bubble, target);

        const name = (target.getAttribute('aria-label') ?? target.textContent).replace(/\s+/g, ' ').trim();

        if (name !== text) {
            target.setAttribute('aria-describedby', bubble.id);
            this.described = target;
        }

        this.current = target;
        clearTimeout(this.recentTimer);
        this.recently = true;
    }

    hide() {
        if (!this.current) {
            return;
        }

        this.bubble.hidden = true;
        this.described?.removeAttribute('aria-describedby');
        this.described = null;
        this.current = null;
        this.recentTimer = setTimeout(() => { this.recently = false; }, 300);
    }

    ensureBubble() {
        if (!this.bubble) {
            this.bubble = document.createElement('div');
            this.bubble.className = 'app-tooltip';
            this.bubble.id = 'app-tooltip';
            this.bubble.setAttribute('role', 'tooltip');
            this.bubble.hidden = true;
        }

        return this.bubble;
    }

    /** L'écart vient de la feuille, par la marge de la bulle : aucune mesure n'est écrite ici. */
    place(bubble, target) {
        const box = target.getBoundingClientRect();
        const style = getComputedStyle(bubble);
        const gap = parseFloat(style.marginTop) || 0;
        const width = bubble.offsetWidth;
        const height = bubble.offsetHeight;
        const viewport = document.documentElement;
        const maxLeft = viewport.clientWidth - width - gap;
        const rtl = style.direction === 'rtl';
        let left;
        let top;

        if (target.dataset.tooltipSide === 'end') {
            left = rtl ? box.left - width - gap : box.right + gap;
            top = box.top + (box.height - height) / 2;
        } else {
            left = box.left + (box.width - width) / 2;
            top = box.top - height - gap;

            if (top < gap) {
                top = box.bottom + gap;
            }
        }

        // La marge décale la bulle d'autant : elle est retranchée de la position.
        bubble.style.left = `${Math.max(gap, Math.min(left, maxLeft)) - gap}px`;
        bubble.style.top = `${Math.max(gap, Math.min(top, viewport.clientHeight - height - gap)) - gap}px`;
    }
}
