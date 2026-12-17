import { Controller } from '@hotwired/stimulus';

/*
 * Ce qu'un fil de conversation demande en plus du navigateur.
 *
 * Posé sur `.app-chat`, avec la cible `thread` sur le fil et la cible `input` sur le champ de la
 * zone de saisie :
 *
 * - le fil s'ouvre sur son dernier message, et y revient quand un message s'ajoute — sauf si
 *   l'on était remonté lire plus haut : on ne perd pas sa ligne ;
 * - le champ s'agrandit avec le texte, jusqu'à la hauteur que la feuille lui laisse ;
 * - Entrée envoie, Maj+Entrée passe à la ligne ; un champ vide n'envoie rien ;
 * - `chat#suggest`, sur un bouton, met son texte (`data-chat-text-param`) dans le champ et y
 *   place le curseur, sans envoyer : on relit avant de partir.
 *
 * Sans script, le formulaire s'envoie par son bouton et le fil reste lisible.
 */
export default class extends Controller {
    static targets = ['thread', 'input'];

    connect() {
        this.atEnd = true;
        this.observer = new MutationObserver(() => this.follow());
        if (this.hasThreadTarget) {
            this.observer.observe(this.threadTarget, { childList: true });
            this.threadTarget.addEventListener('scroll', this.track, { passive: true });
            this.threadTarget.scrollTop = this.threadTarget.scrollHeight;
        }
        this.grow();
    }

    disconnect() {
        this.observer.disconnect();
        if (this.hasThreadTarget) {
            this.threadTarget.removeEventListener('scroll', this.track);
        }
    }

    track = () => {
        const thread = this.threadTarget;
        this.atEnd = thread.scrollHeight - thread.scrollTop - thread.clientHeight < thread.clientHeight / 4;
    };

    inputTargetConnected(input) {
        input.addEventListener('input', this.grow);
        input.addEventListener('keydown', this.send);
    }

    inputTargetDisconnected(input) {
        input.removeEventListener('input', this.grow);
        input.removeEventListener('keydown', this.send);
    }

    grow = () => {
        if (!this.hasInputTarget) {
            return;
        }
        const input = this.inputTarget;
        input.style.height = 'auto';
        input.style.height = `${input.scrollHeight}px`;
    };

    send = (event) => {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) {
            return;
        }
        event.preventDefault();
        if (event.currentTarget.value.trim() !== '') {
            event.currentTarget.form?.requestSubmit();
        }
    };

    suggest({ params: { text } }) {
        if (!this.hasInputTarget) {
            return;
        }
        this.inputTarget.value = text;
        this.grow();
        this.inputTarget.focus();
    }

    /* Seul un fil qui défile en lui-même est ramené : celui qui s'allonge avec la page garde la
       zone de saisie au bas de l'écran, et le nouveau message s'affiche juste au-dessus. */
    follow() {
        if (this.atEnd) {
            this.threadTarget.scrollTop = this.threadTarget.scrollHeight;
        }
    }
}
