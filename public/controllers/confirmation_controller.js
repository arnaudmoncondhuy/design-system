import { Controller } from '@hotwired/stimulus';

/*
 * La fenêtre qui pose une question avant une action, rendue une fois par le gabarit.
 *
 * Elle sert trois demandeurs : le comportement `confirm`, le comportement `unsaved`, et Turbo
 * lui-même, dont l'attribut `data-turbo-confirm` passe par elle plutôt que par la boîte du
 * navigateur. Chacun appelle `ask()`, qui répond par une promesse : oui si la personne a choisi
 * l'action, non si elle a annulé, fermé par Échap ou cliqué à côté.
 *
 * Le bouton d'action reprend le nom et le ton du bouton qui a demandé : « Supprimer », en rouge,
 * plutôt qu'un « Confirmer » qui ne dit pas ce qui va se passer. Un nom trop long pour un bouton,
 * ou absent, laisse le libellé par défaut. Le focus se pose d'abord sur « Annuler » : une touche
 * Entrée tapée trop vite ne déclenche pas l'action.
 */
export default class extends Controller {
    static targets = ['question', 'accept'];

    static values = { accept: String, unsaved: String, leave: String };

    static LONGEST_LABEL = 32;

    connect() {
        this.dismiss = (event) => {
            const boite = this.element.getBoundingClientRect();
            const dedans = event.clientX >= boite.left && event.clientX <= boite.right
                && event.clientY >= boite.top && event.clientY <= boite.bottom;

            if (!dedans) {
                this.element.close();
            }
        };
        this.element.addEventListener('click', this.dismiss);

        this.install = () => {
            const turbo = window.Turbo;
            const method = (message, element, submitter) => this.ask(message, submitter ?? element);

            if (turbo?.config?.forms) {
                turbo.config.forms.confirm = method;
            } else {
                turbo?.setConfirmMethod?.(method);
            }
        };
        this.install();
        document.addEventListener('turbo:load', this.install);
    }

    disconnect() {
        this.element.removeEventListener('click', this.dismiss);
        document.removeEventListener('turbo:load', this.install);
    }

    /**
     * Pose la question et attend la réponse.
     *
     * @param {string} question   la phrase, qui nomme ce qu'elle concerne ; vide, c'est celle
     *                            des modifications non enregistrées
     * @param {?Element} trigger  le bouton ou le lien qui demande, dont l'action reprend le nom
     *                            et le ton
     * @param {string} accept     le nom de l'action, quand aucun bouton ne le donne
     * @param {string} tone       le ton de l'action, quand aucun bouton ne le donne — `danger`
     *                            pour ce qui perd quelque chose
     * @returns {Promise<boolean>}
     */
    ask(question, trigger = null, accept = '', tone = '') {
        if (this.element.open) {
            return Promise.resolve(false);
        }

        this.questionTarget.textContent = question || this.unsavedValue;
        this.describeAccept(trigger, accept, tone);

        return new Promise((resolve) => {
            this.element.addEventListener('close', () => {
                resolve(this.element.returnValue === 'confirm');
                this.element.returnValue = '';
            }, { once: true });
            this.element.showModal();
        });
    }

    describeAccept(trigger, accept, fallbackTone = '') {
        const text = trigger?.matches?.('input[type="submit"]') ? trigger.value : trigger?.textContent;
        const name = trigger?.matches?.('button, a, input[type="submit"]') ? (text ?? '').replace(/\s+/g, ' ').trim() : '';
        const tone = trigger?.dataset?.tone || fallbackTone;

        this.acceptTarget.textContent = name && name.length <= this.constructor.LONGEST_LABEL ? name : (accept || this.acceptValue);

        if (tone) {
            this.acceptTarget.dataset.tone = tone;
        } else {
            delete this.acceptTarget.dataset.tone;
        }
    }
}
