import { Controller } from '@hotwired/stimulus';

/*
 * Copie un texte dans le presse-papiers, et le dit sur le bouton.
 *
 * Posé sur le bouton. Le texte vient de la valeur `text` ; sans elle, de la cible `source` — un
 * champ, dont on copie la valeur, ou n'importe quel élément, dont on copie le texte. Le
 * contrôleur se pose alors sur ce qui contient les deux.
 *
 * Le bouton dit « Copié » un instant : la cible `label` prend le mot de la valeur `done`, et la
 * cible `doneIcon`, une coche, remplace la cible `icon`. Le libellé est une région vivante : le
 * lecteur d'écran annonce le changement. Un bouton qui porte une infobulle — réduit à son icône —
 * la montre avec ce mot pendant le même instant. Le bouton reste caché tant que le comportement ne l'a
 * pas découvert — sans lui, il ne copierait rien.
 */
export default class extends Controller {
    static targets = ['source', 'button', 'label', 'icon', 'doneIcon'];

    static values = { text: String, done: String, duration: { type: Number, default: 2000 } };

    connect() {
        this.trigger().hidden = false;
    }

    disconnect() {
        clearTimeout(this.timer);
    }

    async copy() {
        const text = this.text();

        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const area = document.createElement('textarea');
            area.value = text;
            area.setAttribute('readonly', '');
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.append(area);
            area.select();
            document.execCommand('copy');
            area.remove();
        }

        this.show(true);
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.show(false), this.durationValue);
    }

    show(done) {
        if (this.hasLabelTarget) {
            this.previous ??= this.labelTarget.textContent;
            this.labelTarget.textContent = done ? this.doneValue : this.previous;
        }

        const trigger = this.trigger();

        if (trigger.dataset.tooltip !== undefined) {
            this.previousTooltip ??= trigger.dataset.tooltip;
            trigger.dataset.tooltip = done ? this.doneValue : this.previousTooltip;
            trigger.dispatchEvent(new CustomEvent(done ? 'tooltip:show' : 'tooltip:hide', { bubbles: true }));
        }

        for (const icon of this.iconTargets) {
            icon.hidden = done;
        }

        for (const icon of this.doneIconTargets) {
            icon.hidden = !done;
        }
    }

    text() {
        if (this.hasTextValue && this.textValue !== '') {
            return this.textValue;
        }

        const source = this.sourceTarget;

        return 'value' in source ? source.value : source.textContent.trim();
    }

    trigger() {
        return this.hasButtonTarget ? this.buttonTarget : this.element;
    }
}
