import { Controller } from '@hotwired/stimulus';

/*
 * Prévient avant de quitter un formulaire dont les modifications ne sont pas enregistrées.
 *
 * Posé sur le formulaire. Ce qu'il compare, c'est le contenu : une valeur changée puis remise
 * comme elle était ne retient plus personne. L'envoi du formulaire lève la garde ; un envoi
 * refusé par le serveur la repose.
 *
 * Deux départs sont guettés. Une visite que Turbo conduit est retenue, et la question passe par
 * la fenêtre `confirmation` ; la réponse oui reprend la visite. Une fermeture de l'onglet, un
 * rechargement ou un lien hors de Turbo ne laissent que la boîte du navigateur, qui ne se
 * personnalise pas.
 *
 * La cible `notice`, facultative, se montre tant qu'il y a quelque chose à enregistrer. La valeur
 * `dirty` dit qu'une page revient avec des modifications pas encore enregistrées — un envoi
 * refusé dont les champs sont réaffichés : la garde est posée dès l'ouverture.
 */
export default class extends Controller {
    static targets = ['notice'];

    static values = { question: String, dirty: Boolean };

    connect() {
        this.initial = this.snapshot();
        this.changed = this.dirtyValue;

        this.check = () => this.update(this.dirtyValue || this.snapshot() !== this.initial);
        this.release = () => this.update(false, true);
        // Un envoi que le navigateur fait lui-même n'est retenu par personne ; celui que Turbo
        // conduit, ou qu'une question a suspendu, ne part qu'à `turbo:submit-start`.
        this.submitted = (event) => setTimeout(() => event.defaultPrevented || this.release());
        this.answered = (event) => event.detail.success || this.check();
        this.afterReset = () => setTimeout(this.check);

        this.guardUnload = (event) => {
            if (this.changed) {
                event.preventDefault();
                event.returnValue = '';
            }
        };

        this.guardVisit = (event) => {
            const confirmation = this.confirmation();

            if (!this.changed || !confirmation || !window.Turbo) {
                return;
            }

            event.preventDefault();
            /* Partir perd la saisie : l'action se dit dans le ton du danger. */
            confirmation.ask(this.questionValue, null, confirmation.leaveValue, 'danger').then((accepted) => {
                if (accepted) {
                    this.update(false, true);
                    window.Turbo.visit(event.detail.url);
                }
            });
        };

        this.element.addEventListener('input', this.check);
        this.element.addEventListener('change', this.check);
        this.element.addEventListener('reset', this.afterReset);
        this.element.addEventListener('submit', this.submitted);
        this.element.addEventListener('turbo:submit-start', this.release);
        this.element.addEventListener('turbo:submit-end', this.answered);
        window.addEventListener('beforeunload', this.guardUnload);
        document.addEventListener('turbo:before-visit', this.guardVisit);

        this.update(this.changed);
    }

    disconnect() {
        this.element.removeEventListener('input', this.check);
        this.element.removeEventListener('change', this.check);
        this.element.removeEventListener('reset', this.afterReset);
        this.element.removeEventListener('submit', this.submitted);
        this.element.removeEventListener('turbo:submit-start', this.release);
        this.element.removeEventListener('turbo:submit-end', this.answered);
        window.removeEventListener('beforeunload', this.guardUnload);
        document.removeEventListener('turbo:before-visit', this.guardVisit);
    }

    update(changed, released = false) {
        if (released) {
            this.dirtyValue = false;
        }

        this.changed = changed;

        for (const notice of this.noticeTargets) {
            notice.hidden = !changed;
        }
    }

    /** Le contenu du formulaire, sous une forme qui se compare. Un fichier compte par son nom. */
    snapshot() {
        const entries = [];

        for (const [name, value] of new FormData(this.element)) {
            entries.push([name, typeof value === 'string' ? value : value.name]);
        }

        return JSON.stringify(entries);
    }

    confirmation() {
        const element = document.querySelector('[data-controller~="confirmation"]');

        return element ? this.application.getControllerForElementAndIdentifier(element, 'confirmation') : null;
    }
}
