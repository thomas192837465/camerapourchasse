// Étapes d'un colis annoncées au client par e-mail. `rank` évite de revenir en arrière (ex : ne pas
// annoncer « en route » après « livré »). Utilisé par l'admin (libellés) et le serveur.
export const TRACKING_STAGES = {
  expediee: {
    rank: 1,
    label: "Colis expédié",
    subject: "Votre colis est expédié",
    title: "Votre commande est en chemin !",
    text: "Votre colis vient d'être expédié. Les premières informations de suivi peuvent mettre quelques jours à apparaître.",
  },
  en_transit: {
    rank: 2,
    label: "En transit",
    subject: "Votre colis est en route",
    title: "Votre colis est en route",
    text: "Le transporteur a pris votre colis en charge, il progresse vers chez vous.",
  },
  en_livraison: {
    rank: 3,
    label: "En cours de livraison",
    subject: "Votre colis arrive",
    title: "Votre colis arrive !",
    text: "Votre colis est en cours de livraison. Pensez à relever votre boîte aux lettres.",
  },
  point_retrait: {
    rank: 3,
    label: "À retirer",
    subject: "Votre colis vous attend",
    title: "Votre colis vous attend",
    text: "Votre colis est disponible en point de retrait. Consultez le suivi pour connaître l'adresse et le délai de retrait.",
  },
  echec_livraison: {
    rank: 4,
    label: "Livraison manquée",
    subject: "La livraison de votre colis n'a pas abouti",
    title: "La livraison n'a pas pu se faire",
    text: "Le transporteur n'a pas pu vous remettre votre colis. Consultez le suivi pour savoir comment le récupérer, ou répondez-nous.",
  },
  livree: {
    rank: 5,
    label: "Livré",
    subject: "Votre colis est livré",
    title: "Votre colis est livré",
    text: "Votre colis a été livré. Nous vous souhaitons de belles observations !",
  },
};

// Statut principal 17TRACK → étape annoncée. « Exception » (retour, perte, douane...) n'est pas
// envoyé au client automatiquement : le vendeur est averti et décide.
const FROM_17TRACK = {
  InTransit: "en_transit",
  OutForDelivery: "en_livraison",
  AvailableForPickup: "point_retrait",
  DeliveryFailure: "echec_livraison",
  Delivered: "livree",
};

export const stageFrom17Track = (status) => FROM_17TRACK[status] || null;

export const defaultTrackingUrl = (number) => `https://t.17track.net/fr#nums=${encodeURIComponent(number)}`;
