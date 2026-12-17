import { Controller } from '@hotwired/stimulus';

/*
 * Les messages éphémères, posés par-dessus la page.
 *
 * Sans script, ils restent en tête du contenu, dans le flux : lisibles, et sans rien qui recouvre
 * la page. Le comportement les fait flotter dans un coin, par `data-floating` que la feuille
 * dessine, et découvre le bouton qui les ferme — caché dans le gabarit, puisqu'il ne ferait rien
 * sans lui.
 *
 * Un message peut aussi naître dans la page, sans rechargement : un script envoie l'événement
 * `flashes:show` sur `window`, avec le texte et le ton —
 *
 *     window.dispatchEvent(new CustomEvent('flashes:show', { detail: { message: 'Copié', tone: 'success' } }));
 *
 * — et le message prend la forme de ceux du serveur, d'après le modèle que le gabarit rend. Un
 * message ajouté par un flux Turbo dans le cadre est traité de même.
 *
 * Un message qui dit que tout s'est bien passé se retire seul. Un avertissement ou un échec reste
 * jusqu'à ce qu'on le ferme : il demande peut-être d'agir, et doit pouvoir se relire. Le délai
 * s'interrompt tant que le pointeur ou le focus est sur les messages, et repart en entier quand
 * les deux les ont quittés : on ne retire pas une phrase pendant qu'on la lit.
 *
 * Les messages ne partent pas dans la copie que Turbo garde de la page : revenue par le bouton
 * Précédent, elle les afficherait de nouveau, comme si ce qu'ils annoncent venait de se produire.
 * Le cadre, lui, reste, pour les messages qui viendront.
 */
export default class extends Controller {
    static targets = ['message', 'close', 'template'];

    static values = { delay: { type: Number, default: 6000 } };

    static LASTING = ['danger', 'warning'];

    initialize() {
        this.timers = new Map();
        this.holds = new Set();
    }

    connect() {
        this.element.dataset.floating = '';

        this.onPointerEnter = () => this.pause('pointer');
        this.onPointerLeave = () => this.resume('pointer');
        this.onFocusIn = () => this.pause('focus');
        this.onFocusOut = (event) => {
            if (!this.element.contains(event.relatedTarget)) {
                this.resume('focus');
            }
        };
        this.onShow = (event) => this.show(event.detail ?? {});
        this.onBeforeCache = () => {
            for (const message of this.messageTargets) {
                message.remove();
            }
        };

        this.element.addEventListener('pointerenter', this.onPointerEnter);
        this.element.addEventListener('pointerleave', this.onPointerLeave);
        this.element.addEventListener('focusin', this.onFocusIn);
        this.element.addEventListener('focusout', this.onFocusOut);
        window.addEventListener('flashes:show', this.onShow);
        document.addEventListener('turbo:before-cache', this.onBeforeCache);

        // Un message qui paraît sous un pointeur immobile ne reçoit pas d'entrée.
        if (this.element.matches(':hover')) {
            this.pause('pointer');
        }
    }

    disconnect() {
        for (const timer of this.timers.values()) {
            clearTimeout(timer);
        }
        this.timers.clear();
        this.element.removeEventListener('pointerenter', this.onPointerEnter);
        this.element.removeEventListener('pointerleave', this.onPointerLeave);
        this.element.removeEventListener('focusin', this.onFocusIn);
        this.element.removeEventListener('focusout', this.onFocusOut);
        window.removeEventListener('flashes:show', this.onShow);
        document.removeEventListener('turbo:before-cache', this.onBeforeCache);
    }

    messageTargetConnected(message) {
        this.element.hidden = false;
        this.schedule(message);
    }

    messageTargetDisconnected(message) {
        clearTimeout(this.timers.get(message));
        this.timers.delete(message);

        if (this.messageTargets.length === 0) {
            this.element.hidden = true;
            this.holds.delete('focus');
        }
    }

    closeTargetConnected(button) {
        button.hidden = false;
    }

    /** Ajoute un message, d'après le modèle du gabarit. */
    show({ message, tone = 'info' }) {
        if (!message || !this.hasTemplateTarget) {
            return;
        }

        const alert = this.templateTarget.content.firstElementChild.cloneNode(true);
        alert.dataset.tone = tone;
        alert.querySelector('[data-flashes-text]').textContent = message;
        this.element.append(alert);
    }

    close(event) {
        this.messageTargets.find((message) => message.contains(event.currentTarget))?.remove();

        // Le message retiré emporte le focus sans que le navigateur signale toujours son départ.
        if (!this.element.contains(document.activeElement)) {
            this.resume('focus');
        }
    }

    pause(reason) {
        this.holds.add(reason);

        for (const timer of this.timers.values()) {
            clearTimeout(timer);
        }
        this.timers.clear();
    }

    resume(reason) {
        this.holds.delete(reason);

        if (this.holds.size === 0) {
            for (const message of this.messageTargets) {
                this.schedule(message);
            }
        }
    }

    schedule(message) {
        if (this.holds.size > 0 || this.constructor.LASTING.includes(message.dataset.tone)) {
            return;
        }

        clearTimeout(this.timers.get(message));
        this.timers.set(message, setTimeout(() => message.remove(), this.delayValue));
    }
}
