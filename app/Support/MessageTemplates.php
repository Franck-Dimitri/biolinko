<?php

namespace App\Support;

/**
 * Modèles de messages aux vendeurs, par domaine. Courts : ils tiennent dans une notification (180 caractères).
 * « segment » (voir SellerSegments) : vendeurs présélectionnés ; sans segment, le choix reste à l'administrateur.
 */
class MessageTemplates
{
    /** Passage que l'administrateur doit remplacer : l'envoi est refusé tant qu'il reste. */
    public const BLANK = '[à compléter';

    /** domaine => [nature, page ouverte, segment, titre, message][] */
    private const ALL = [
        'Boutique' => [
            ['info', 'boutique', 'setup', 'Terminez votre boutique', 'Votre boutique est commencée, mais pas encore terminée. Choisissez son nom, son style et son adresse : vos clients pourront bientôt y commander.'],
            ['info', 'accueil', 'unpublished', 'Votre boutique attend d’être publiée', 'Vos produits sont prêts, mais vos clients ne voient pas encore votre boutique. Ouvrez l’accueil et mettez-la en ligne.'],
            ['conseil', 'boutique', 'no_visuals', 'Ajoutez votre logo', 'Votre boutique n’a ni logo ni bannière. Ajoutez-les : vos clients vous reconnaîtront tout de suite.'],
            ['conseil', 'boutique', null, 'Partagez le lien de votre boutique', 'Mettez l’adresse de votre boutique dans votre bio Instagram et TikTok, et dans votre statut WhatsApp.'],
        ],
        'Produits' => [
            ['info', 'produits', 'no_products', 'Ajoutez votre premier produit', 'Votre boutique n’a pas encore de produit en vente. Une photo, un prix, une quantité : votre premier article est prêt.'],
            ['info', 'produits', 'low_stock', 'Vérifiez votre stock', 'Un ou plusieurs de vos produits sont épuisés ou presque. Mettez les quantités à jour pour ne pas manquer une vente.'],
            ['conseil', 'produits', null, 'De belles photos aident à vendre', 'Photographiez vos produits à la lumière du jour, sur un fond simple, et montrez-les sous plusieurs angles.'],
        ],
        'Commandes' => [
            ['important', 'commandes', 'to_deliver', 'Des commandes payées vous attendent', 'Un ou plusieurs clients ont payé et attendent leur commande. Préparez-la, puis mettez son statut à jour.'],
            ['conseil', 'commandes', 'no_orders', 'Faites venir vos premiers clients', 'Votre boutique est en ligne. Envoyez son lien à vos contacts et partagez un produit en statut WhatsApp aujourd’hui.'],
            ['conseil', 'clients', null, 'Relancez les paniers abandonnés', 'Des clients commencent parfois une commande sans payer. Retrouvez-les dans la page Clients et écrivez-leur un mot.'],
        ],
        'Livraison et promos' => [
            ['info', 'livraison', 'no_delivery', 'Réglez vos frais de livraison', 'Vous n’avez pas encore indiqué vos zones de livraison. Ajoutez vos villes et vos tarifs : le client voit le total avant de payer.'],
            ['conseil', 'livraison', null, 'Créez un code promo', 'Un code promo donne envie de commander. Créez le vôtre, puis partagez-le à vos clients.'],
        ],
        'Argent' => [
            ['info', 'portefeuille', 'no_payout', 'Ajoutez votre numéro de retrait', 'Indiquez le numéro Mobile Money sur lequel recevoir votre argent. Sans lui, vous ne pouvez pas faire de retrait.'],
            ['info', 'portefeuille', null, 'Suivez votre argent', 'Votre portefeuille montre l’argent disponible, celui qui est en attente et tous vos retraits.'],
        ],
        'Identité' => [
            ['info', 'identite', 'no_identity', 'Vérifiez votre identité', 'Il nous faut votre pièce d’identité et un selfie pour autoriser vos retraits. Faites-le dès maintenant.'],
            ['important', 'identite', 'identity_rejected', 'Votre vérification est à refaire', 'Nous n’avons pas pu valider votre identité. Ouvrez la page pour lire le motif et renvoyer vos photos.'],
        ],
        'Abonnement' => [
            ['important', 'abonnement', 'plan_ending', 'Votre formule se termine bientôt', 'Il reste 7 jours ou moins à votre formule. Renouvelez-la pour garder vos avantages, ou revenez au Starter gratuit.'],
            ['info', 'abonnement', 'plan_expired', 'Votre formule a expiré', 'Votre boutique suit maintenant les limites du Starter gratuit. Reprenez une formule quand vous le souhaitez.'],
            ['offre', 'abonnement', null, 'Une offre pour vous', '[à compléter : l’offre, sa durée et la date de fin]'],
        ],
        'Marketing' => [
            ['conseil', 'smartlinks', null, 'Vendez avec un simple lien', 'Créez un lien de paiement pour un produit et envoyez-le à votre client. Il paie sans parcourir toute la boutique.'],
            ['conseil', 'marketing', null, 'Faites-vous trouver sur Google', 'Ajoutez un titre et une description à votre boutique, avec les mots que vos clients cherchent.'],
        ],
        'Application' => [
            ['nouveaute', 'accueil', null, 'Installez Biolinko sur votre téléphone', 'Ouvrez Biolinko sur votre téléphone, installez l’application et activez les notifications pour être prévenu de chaque vente.'],
            ['nouveaute', 'accueil', null, 'Du nouveau sur Biolinko', '[à compléter : la nouveauté et ce qu’elle apporte]'],
            ['important', 'accueil', null, 'Maintenance prévue', 'Biolinko sera indisponible le [à compléter : date, heure et durée]. Vos données ne changent pas.'],
            ['important', 'compte', null, 'Protégez votre compte', 'Ne donnez jamais votre mot de passe ni vos codes, même à une personne qui dit travailler pour Biolinko.'],
        ],
        'Accueil' => [
            ['info', 'accueil', null, 'Bienvenue sur Biolinko', 'Votre espace est prêt. Ajoutez vos produits, mettez votre boutique en ligne, puis partagez son lien.'],
            ['info', 'accueil', null, 'Merci pour votre confiance', 'Merci de vendre avec Biolinko. Une question, une idée ? Écrivez-nous depuis la page Contact du site.'],
        ],
    ];

    /** @return list<array{domain: string, kind: string, page: string, segment: ?string, title: string, body: string}> */
    public static function all(): array
    {
        return collect(self::ALL)->flatMap(fn (array $list, string $domain) => array_map(
            fn (array $t) => ['domain' => $domain] + array_combine(['kind', 'page', 'segment', 'title', 'body'], $t), $list
        ))->values()->all();
    }
}
