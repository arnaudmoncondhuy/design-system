import { Controller } from '@hotwired/stimulus';

/*
 * Une question avant une action qui ne se rattrape pas.
 *
 * Posé sur un formulaire (`submit->confirm#ask`) ou sur un lien (`click->confirm#ask`). La
 * question vient de l'écran, et nomme ce qu'elle concerne : « Supprimer ceci ? » ne dit pas ce
 * qu'on est en train de supprimer.
 *
 * Elle s'affiche dans la fenêtre que le gabarit rend une fois, `confirmation`. L'envoi ou le
 * clic est retenu le temps de la réponse, puis rejoué tel quel si la personne accepte : le
 * bouton qui a envoyé le formulaire reste celui qui l'envoie, avec son nom et sa valeur. Une page
 * qui n'a pas cette fenêtre pose la question dans la boîte du navigateur.
 *
 * Elle évite le clic de trop, et rien de plus : ce qui protège vraiment se tient côté serveur.
 */
export default class extends Controller {
    static values = { question: String };

    ask(event) {
        if (this.granted) {
            this.granted = false;
            return;
        }

        const confirmation = this.confirmation();

        if (!confirmation) {
            if (!window.confirm(this.questionValue)) {
                event.preventDefault();
            }
            return;
        }

        event.preventDefault();

        const target = event.currentTarget;
        const submitter = event.type === 'submit' ? event.submitter : null;

        confirmation.ask(this.questionValue, submitter ?? target).then((accepted) => {
            if (!accepted) {
                return;
            }

            this.granted = true;

            if (event.type === 'submit') {
                submitter ? target.requestSubmit(submitter) : target.requestSubmit();
            } else {
                target.click();
            }
        });
    }

    confirmation() {
        const element = document.querySelector('[data-controller~="confirmation"]');

        return element ? this.application.getControllerForElementAndIdentifier(element, 'confirmation') : null;
    }
}
