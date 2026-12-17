<?php

declare(strict_types=1);

namespace ArnaudMoncondhuy\DesignSystem\Controller;

use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Generator\UrlGeneratorInterface;
use Twig\Environment;

/**
 * Les pages d'exemple de la vitrine : quelques écrans d'une application inventée, composés
 * uniquement avec le catalogue, pour juger une palette sur une page entière plutôt que sur des
 * composants posés côte à côte.
 *
 * Leurs données sont inventées et écrites ici, comme les donnerait le modèle d'une application :
 * la liste, chaque fiche et le formulaire parlent ainsi du même dossier. Aucune application ne
 * s'en sert : elles vivent et meurent avec la vitrine, sous la même route et le même accès.
 *
 * Rien ne s'enregistre. La connexion s'envoie en POST — un mot de passe ne passe jamais dans
 * l'adresse — : toute adresse et tout mot de passe non vides renvoient au tableau de bord, le
 * reste revient sur la page avec le statut 422, celui que Turbo attend d'un envoi refusé.
 */
final readonly class StyleguideExampleController
{
    /** Le nom de chaque page dans l'adresse, et le gabarit qui la rend. */
    public const array PAGES = [
        'dashboard' => '@DesignSystem/examples/dashboard.html.twig',
        'records' => '@DesignSystem/examples/records.html.twig',
        'form' => '@DesignSystem/examples/form.html.twig',
        'login' => '@DesignSystem/examples/login.html.twig',
        'assistant' => '@DesignSystem/examples/assistant.html.twig',
    ];

    /** Le dossier que le formulaire modifie quand l'adresse n'en nomme aucun. */
    private const string DEFAULT_RECORD = 'DOS-2026-128';

    /** Les dossiers ouverts, du plus récent au plus ancien. */
    private const array RECORDS = [
        ['ref' => 'DOS-2026-131', 'client' => 'Boulangerie Martel', 'subject' => 'Remplacement de la caisse', 'contact' => 'M. Martel', 'email' => 'contact@boulangerie-martel.fr', 'phone' => '02 35 11 22 33', 'owner' => 'Yanis Morel', 'initials' => 'YM', 'hue' => 4, 'status' => 'late', 'step' => 2, 'due' => '2026-12-09', 'amount' => '1 240,00 €'],
        ['ref' => 'DOS-2026-130', 'client' => 'Garage Lemoine', 'subject' => 'Poste de l\'atelier qui redémarre seul', 'contact' => 'Mme Lemoine', 'email' => 'atelier@garage-lemoine.fr', 'phone' => '02 35 44 55 66', 'owner' => 'Camille Laurent', 'initials' => 'CL', 'hue' => 2, 'status' => 'progress', 'step' => 2, 'due' => '2026-12-15', 'amount' => '180,00 €'],
        ['ref' => 'DOS-2026-129', 'client' => 'Pharmacie des Tilleuls', 'subject' => 'Messagerie à migrer', 'contact' => 'M. Duval, pharmacien', 'email' => 'pharmacie.tilleuls@example.org', 'phone' => '02 35 77 88 99', 'owner' => 'Inès Garnier', 'initials' => 'IG', 'hue' => 6, 'status' => 'waiting', 'step' => 1, 'due' => '2026-12-16', 'amount' => '640,00 €'],
        ['ref' => 'DOS-2026-128', 'client' => 'École Jules-Ferry', 'subject' => 'Douze portables à préparer', 'contact' => 'Mme Perrin, directrice', 'email' => 'direction@ecole-jules-ferry.fr', 'phone' => '02 35 00 00 00', 'owner' => 'Yanis Morel', 'initials' => 'YM', 'hue' => 4, 'status' => 'progress', 'step' => 2, 'due' => '2026-12-18', 'amount' => '2 880,00 €', 'note' => 'Livraison en deux fois, six portables le 18/12 et six le 8 janvier.', 'details' => 'Installation du système, des logiciels de la classe et du filtrage. Remise prévue avant les vacances.'],
        ['ref' => 'DOS-2026-127', 'client' => 'Cabinet Rousseau', 'subject' => 'Sauvegarde qui échoue chaque nuit', 'contact' => 'Me Rousseau', 'email' => 'secretariat@cabinet-rousseau.fr', 'phone' => '02 35 12 34 56', 'owner' => 'Camille Laurent', 'initials' => 'CL', 'hue' => 2, 'status' => 'late', 'step' => 2, 'due' => '2026-12-11', 'amount' => '95,00 €'],
        ['ref' => 'DOS-2026-126', 'client' => 'Fromagerie Pottier', 'subject' => 'Site internet à remettre en ligne', 'contact' => 'Mme Pottier', 'email' => 'bonjour@fromagerie-pottier.fr', 'phone' => '02 35 65 43 21', 'owner' => 'Inès Garnier', 'initials' => 'IG', 'hue' => 6, 'status' => 'new', 'step' => 1, 'due' => '2026-12-22', 'amount' => null],
        ['ref' => 'DOS-2026-119', 'client' => 'Mairie de Saint-Aubin', 'subject' => 'Imprimante du secrétariat', 'contact' => 'M. Leroy, secrétaire de mairie', 'email' => 'mairie@saint-aubin.example.org', 'phone' => '02 35 98 76 54', 'owner' => 'Yanis Morel', 'initials' => 'YM', 'hue' => 4, 'status' => 'late', 'step' => 2, 'due' => '2026-12-14', 'amount' => '210,00 €'],
    ];

    public function __construct(private Environment $twig, private UrlGeneratorInterface $urls)
    {
    }

    public function __invoke(string $page, Request $request): Response
    {
        $template = self::PAGES[$page] ?? throw new NotFoundHttpException(\sprintf('La page d\'exemple « %s » n\'existe pas.', $page));

        $refused = false;

        if ($request->isMethod('POST')) {
            if ('login' !== $page) {
                throw new NotFoundHttpException('Seule la page de connexion reçoit un envoi.');
            }

            if ($this->signsIn($request)) {
                return new RedirectResponse($this->urls->generate('design_system_styleguide_example', ['page' => 'dashboard']), Response::HTTP_SEE_OTHER);
            }

            $refused = true;
        }

        // Un dossier qu'on vient de clore quitte la liste des dossiers ouverts.
        $records = array_column(self::RECORDS, null, 'ref');
        unset($records[$request->query->getString('closed')]);
        // Le formulaire s'ouvre toujours sur un dossier ; la liste ne retient une ligne que si
        // l'adresse la nomme.
        $ref = $request->query->getString('record');

        return new Response($this->twig->render($template, [
            'records' => $records,
            'record' => $records[$ref] ?? $records[self::DEFAULT_RECORD] ?? reset($records),
            'selected' => isset($records[$ref]) ? $ref : null,
            'refused' => $refused,
        ]), $refused ? Response::HTTP_UNPROCESSABLE_ENTITY : Response::HTTP_OK);
    }

    /** Vrai quand le formulaire de connexion porte une adresse et un mot de passe. */
    private function signsIn(Request $request): bool
    {
        return str_contains($request->request->getString('email'), '@') && '' !== $request->request->getString('password');
    }
}
