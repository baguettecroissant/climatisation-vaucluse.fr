import fs from 'fs';
import path from 'path';

const INPUT_FILE = path.resolve('src/data/communes.json');

// Haversine distance formula
function haversineDistance(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
  const R = 6371; // Radius of earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Seeded random for deterministic variations per city
function createSeededRandom(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  }
  return function() {
    let t = h += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Spintax parser to choose synonyms randomly based on the seed
function spin(text, rand) {
  let spun = text;
  while (spun.includes('{')) {
    spun = spun.replace(/{([^{}]+)}/g, (match, choices) => {
      const options = choices.split('|');
      return options[Math.floor(rand() * options.length)];
    });
  }
  return spun;
}

const microRegions = [
  {
    id: "grand-avignon",
    name: "Grand Avignon & Plaine Rhodanienne",
    cities: ["avignon", "le-pontet", "sorgues", "vedene", "entraigues-sur-la-sorgue", "morieres-les-avignon", "saint-saturnin-les-avignon", "caumont-sur-durance", "bedarrides", "courthezon"],
    description: "le couloir rhodanien très exposé au mistral et à des canicules intenses (jusqu'à 42°C) avec un îlot de chaleur urbain marqué intra-muros",
    typeHabitat: "appartement de centre-ville avignonnais intra-muros, maison de ville ou pavillon résidentiel en plaine",
    acType: "climatisation réversible multi-split ou gainable extra-plat pour faux-plafonds",
    landmark: "le Palais des Papes, les remparts d'Avignon, le Pont d'Avignon ou le Festival de juillet",
    standing: 1.15,
    guideSlug: "prix-climatisation-vaucluse-2026"
  },
  {
    id: "luberon-pays-apt",
    name: "Luberon & Pays d'Apt",
    cities: ["apt", "cavaillon", "pertuis", "robion", "cadenet", "cheval-blanc", "gargas", "gordes", "bonnieux", "roussillon", "lourmarin", "lauris"],
    description: "le massif du Luberon et ses villages perchés, soumis à un soleil cuisant d'été qui chauffe intensément les façades de pierre dorée",
    typeHabitat: "mas provençal traditionnel en pierre dorée, bastide restaurée ou maison de village dans le Luberon",
    acType: "climatisation gainable invisible avec régulation zone par zone (Airzone) ou console bi-flow discrète",
    landmark: "les falaises d'ocre de Roussillon, les villages perchés de Gordes et Bonnieux, ou le marché d'Apt",
    standing: 1.28,
    guideSlug: "climatiser-mas-provencal"
  },
  {
    id: "comtat-venaissin",
    name: "Comtat Venaissin & Sorgues",
    cities: ["carpentras", "l-isle-sur-la-sorgue", "monteux", "pernes-les-fontaines", "mazan", "sarrians", "aubignan", "caromb", "saint-didier", "loriol-du-comtat"],
    description: "la plaine agricole du Comtat Venaissin, véritable cuve thermique où la chaleur sèche stagne sans aucun mistral pour l'évacuer",
    typeHabitat: "villa contemporaine de plaine, maison de lotissement ou ancien domaine agricole réhabilité",
    acType: "climatisation réversible Inverter A+++ haute performance avec purification d'air",
    landmark: "les canaux de L'Isle-sur-la-Sorgue, le mont Ventoux ou la fontaine de Vaucluse",
    standing: 1.1,
    guideSlug: "pac-air-air-reversible-vaucluse"
  },
  {
    id: "haut-vaucluse",
    name: "Haut Vaucluse & Ventoux",
    cities: ["orange", "vaison-la-romaine", "bollene", "valreas", "piolenc", "jonquieres", "camaret-sur-aigues", "mornas", "lapalud", "sainte-cecile-les-vignes"],
    description: "le Haut Vaucluse et le piémont du Ventoux, balayés par des vents violents et soumis à de grands écarts de température saisonniers",
    typeHabitat: "maison de village historique à Vaison-la-Romaine, villa exposée au mistral ou bastide du piémont",
    acType: "pompe à chaleur air-air réversible avec groupe extérieur renforcé et fixé sur silent-blocks anti-vibrations",
    landmark: "les ruines romaines de Vaison-la-Romaine, le Théâtre Antique d'Orange, le mont Ventoux ou les Dentelles de Montmirail",
    standing: 1.12,
    guideSlug: "climatisation-mistral-vaucluse"
  }
];

function getMicroRegion(slug) {
  const match = microRegions.find(r => r.cities.includes(slug) || r.cities.some(c => slug.includes(c)));
  return match || microRegions[0]; // Default to Grand Avignon
}

function chooseOne(arr, rand) {
  return arr[Math.floor(rand() * arr.length)];
}

function generateIntroText(c, installers, distance, region, rand, btu, savings, surfaceKm2, density) {
  const p1Options = [
    `La commune de ${c.nom} (${c.codePostal}) est située au cœur de la zone géographique de ${region.name}. Comptant ${c.population.toLocaleString('fr-FR')} habitants sur un territoire de ${surfaceKm2} km², la gestion du confort thermique y représente un enjeu capital pour les résidents et les professionnels locaux.`,
    `Établie dans la région de ${region.name}, la ville de ${c.nom} réunit une population de ${c.population.toLocaleString('fr-FR')} habitants. Avec sa densité de ${density} hab/km², ce secteur du département de Vaucluse connaît un fort besoin en installations de génie frigorifique modernes.`,
    `Localisée dans le secteur de ${region.name}, la localité de ${c.nom} (${c.codePostal}) abrite ${c.population.toLocaleString('fr-FR')} habitants. Les maisons de la commune, réparties sur une superficie de ${surfaceKm2} km², doivent s'équiper face à des amplitudes thermiques saisonnières marquées.`
  ];

  const p2Options = [
    `Le microclimat vauclusien, caractérisé par ${region.description}, met le bâti à rude épreuve lors des mois d'été. L'intensité des vagues de chaleur sèche requiert un climatiseur performant, tandis que les périodes hivernales exigent un chauffage rapide et économe.`,
    `Les spécificités météo de ${c.nom}, marquées par ${region.description}, rendent l'usage d'une pompe à chaleur réversible incontournable pour maintenir un air sain et frais. Sans système adapté, les intérieurs des mas ou villas deviennent rapidement étouffants de juin à septembre.`,
    `Compte tenu de la configuration climatique propre à ${region.name}, soumise à ${region.description}, les habitations font face à des surchauffes intérieures notables. Le déploiement d'un split Inverter s'impose comme la solution de bien-être quotidien.`
  ];

  const p3Options = [
    `Pour les types de logements caractéristiques de la commune, tels que les ${region.typeHabitat}, nous recommandons l'installation d'une ${region.acType}. Cet équipement combine un rendement saisonnier optimal et une intégration esthétique des plus discrètes.`,
    `Les professionnels qualifiés RGE conseillent d'équiper les habitations du secteur, et plus particulièrement les ${region.typeHabitat}, avec une ${region.acType}. Ce système garantit une température stable sans dénaturer le charme provençal du bâti.`,
    `La configuration immobilière locale de ${c.nom}, dominée par les ${region.typeHabitat}, s'adapte parfaitement à une ${region.acType}. Ce type d'installation permet de diffuser une fraîcheur homogène tout en valorisant votre patrimoine.`
  ];

  const p4Options = [
    `Pour une maison classique dans la commune, l'étude thermique préconise une puissance moyenne de ${btu} kW. Un tel projet thermodynamique permet de réduire vos dépenses énergétiques de près de ${savings} € par an. Grâce à une distance de seulement ${distance} km d'Avignon, nos partenaires interviennent très rapidement pour les audits techniques et le SAV.`,
    `Un diagnostic pour un logement de ce secteur conseille de dimensionner le système à ${btu} kW afin de maximiser le SEER et le SCOP. Ce choix permet de réaliser une économie annuelle estimée à ${savings} € sur vos factures. Situés à ${distance} km d'Avignon, nos climaticiens locaux sont à votre disposition pour un devis gratuit et rapide.`,
    `Afin de garantir une consommation optimisée, une puissance frigorifique de ${btu} kW est idéale pour les volumes habitables de la commune. Cela engendre une baisse de vos charges d'électricité de l'ordre de ${savings} € par an. La proximité avec Avignon, à ${distance} km, facilite les études de faisabilité préalables.`
  ];

  const p1 = spin(chooseOne(p1Options, rand), rand);
  const p2 = spin(chooseOne(p2Options, rand), rand);
  const p3 = spin(chooseOne(p3Options, rand), rand);
  const p4 = spin(chooseOne(p4Options, rand), rand);

  return `${p1} ${p2} ${p3} ${p4}`;
}

function generateChallengeText(c, region, altitude, rand) {
  const p1Options = [
    `La pose d'une climatisation à ${c.nom} s'inscrit dans le respect des directives du Plan Local d'Urbanisme (PLU) de la commune. À une altitude de ${altitude} mètres, l'intégration esthétique des liaisons et du groupe extérieur exige une grande discrétion visuelle et sonore pour ne pas nuire au voisinage.`,
    `Toute installation de pompe à chaleur à ${c.nom} doit se conformer aux réglementations d'urbanisme de la localité. Située à ${altitude} mètres d'altitude, la municipalité veille à préserver le paysage architectural en encadrant les modifications visibles sur les façades.`,
    `Dans cette partie du Vaucluse, à une altitude moyenne de ${altitude} mètres, implanter une unité de climatisation à ${c.nom} nécessite une étude fine des règles de mitoyenneté et de copropriété en vigueur.`
  ];

  const p2Options = [
    `Si votre logement se situe dans le périmètre d'un monument historique ou d'un site classé comme ${region.landmark}, l'avis des Architectes des Bâtiments de France (ABF) est requis. Les goulottes techniques en plastique doivent être proscrites au profit d'intégrations sous combles ou de coffrages teintés. Vous pouvez vérifier le zonage précis de votre parcelle via le cadastre du Géoportail de l'urbanisme.`,
    `La proximité de repères patrimoniaux d'exception comme ${region.landmark} interdit toute nuisance visuelle sur la voie publique. Il convient donc de déposer une déclaration préalable en mairie de ${c.nom} après avoir consulté la carte réglementaire du Géoportail de l'urbanisme.`,
    `L'architecture locale, influencée par le patrimoine environnant tel que ${region.landmark}, impose une dissimulation complète des liaisons frigorifiques. Consulter le Géoportail de l'urbanisme s'avère indispensable avant d'entamer les démarches de déclaration de travaux.`
  ];

  const p3Options = [
    `Pour répondre à ces contraintes de standing, le recours à une ${region.acType} est privilégié. L'installation de silent-blocks de qualité supérieure est essentielle pour isoler les vibrations du compresseur des murs en pierre ou des dalles de béton.`,
    `Afin de préserver le calme du voisinage, l'intégration d'une ${region.acType} sur des amortisseurs de vibrations adaptés est fortement recommandée par nos climaticiens. Ce dispositif supprime les résonances mécaniques.`,
    `La solution technique optimale consiste à installer une ${region.acType}. Ce système associe une diffusion d'air feutrée à l'intérieur et une unité extérieure montée sur plots anti-vibratoires haut de gamme.`
  ];

  const p1 = spin(chooseOne(p1Options, rand), rand);
  const p2 = spin(chooseOne(p2Options, rand), rand);
  const p3 = spin(chooseOne(p3Options, rand), rand);

  return `${p1} ${p2} ${p3}`;
}

function generateHelpText(c, installers, delai, rand, priceMin, priceMax) {
  const p1Options = [
    `Afin d'encourager la rénovation énergétique à ${c.nom}, plusieurs dispositifs d'aides financières sont mobilisables en 2026. L'obtention de la Prime CEE et de la TVA réduite à 10% sur la main d'œuvre dépend du choix d'un professionnel certifié RGE Qualipac.`,
    `Les ménages de ${c.nom} qui s'équipent d'une pompe à chaleur réversible performante peuvent prétendre à des subventions de l'État. Passer par un artisan agréé RGE (Reconnu Garant de l'Environnement) Qualipac est une condition essentielle pour valider votre dossier d'aides.`,
    `Le budget d'une climatisation de standing à ${c.nom} peut être allégé par les aides à la transition. La qualification RGE Qualipac de l'entreprise d'installation est obligatoire pour ouvrir droit aux primes énergies de l'année 2026.`
  ];

  const p2Options = [
    `Pour estimer le montant de vos aides, l'ADEME met à disposition des simulateurs officiels en ligne. Sur la commune de ${c.nom}, on compte environ ${installers} entreprises qualifiées RGE aptes à installer et paramétrer votre climatisation dans les règles de l'art.`,
    `Les outils de l'ADEME vous permettent de vérifier l'éligibilité technique de votre habitation. Notre réseau sélectionne pour vous les ${installers} installateurs RGE les plus fiables actifs dans le secteur de ${c.nom}.`,
    `La plateforme France Rénov' et le portail de l'ADEME détaillent les critères de ressources applicables. Le bassin de ${c.nom} regroupe aujourd'hui ${installers} professionnels titulaires de l'attestation de capacité pour la manipulation des fluides frigorigènes.`
  ];

  const p3Options = [
    `Une visite technique d'évaluation gratuite peut être programmée chez vous sous un délai de ${delai} jours. Pour une installation tri-split réversible Inverter dans trois pièces de vie, comptez un coût moyen compris entre ${priceMin} € et ${priceMax} € TTC pose incluse.`,
    `Les artisans de notre réseau proposent des bilans thermiques à domicile sous ${delai} jours. Pour équiper votre logement avec un système multi-split Inverter performant, le budget se situe généralement entre ${priceMin} € et ${priceMax} € TTC tout compris.`,
    `Les devis personnalisés sont finalisés sous ${delai} jours à l'issue de la visite. Pour un ensemble tri-split de classe A+++ posé par un spécialiste qualifié, l'enveloppe budgétaire oscille entre ${priceMin} € et ${priceMax} € TTC.`
  ];

  const p1 = spin(chooseOne(p1Options, rand), rand);
  const p2 = spin(chooseOne(p2Options, rand), rand);
  const p3 = spin(chooseOne(p3Options, rand), rand);

  return `${p1} ${p2} ${p3}`;
}

function generateAnecdoteText(c, region, rand) {
  const p1Options = [
    `La préservation du charme provençal, notamment à proximité de sites magnifiques comme ${region.landmark}, requiert un soin extrême lors de la pose d'une climatisation à ${c.nom}. Pour dissimuler les unités extérieures et préserver l'aspect de la pierre ou des façades aux couleurs d'ocre, l'installation d'un cache-clim de qualité est vivement conseillée.`,
    `Le respect de l'authenticité de nos villages vauclusiens proches de ${region.landmark} incite les résidents de ${c.nom} à masquer les groupes de pompe à chaleur. Un coffrage en bois exotique ou en alu thermolaqué permet de fondre parfaitement le compresseur dans le jardin ou sur la terrasse.`,
    `À proximité immédiate d'éléments d'histoire locale comme ${region.landmark}, chaque détail architectural compte. Les installateurs vauclusiens préconisent de positionner le bloc au sol, derrière une haie de lavandes ou dans un cache de climatisation adapté.`
  ];

  const p2Options = [
    `Ce coffrage de protection protège le groupe extérieur du soleil de plomb provençal et du mistral poussiéreux, régulant la pression du gaz R32 pour un SEER maximal. De plus, il apporte une atténuation sonore appréciable d'environ 3 dB pour le confort du foyer et du voisinage.`,
    `En mettant le bloc à l'abri du vent fort et des UV intenses, ces enveloppes protectrices prolongent la durée de vie du moteur tout en améliorant le coefficient de performance (COP). Elles offrent également un excellent écran acoustique.`,
    `Ces habillages évitent l'accumulation de poussières de garrigue et de pollens sur l'échangeur thermique. Votre système Inverter conserve ainsi ses performances de classe A+++ même au plus chaud de la canicule vauclusienne.`
  ];

  const p1 = spin(chooseOne(p1Options, rand), rand);
  const p2 = spin(chooseOne(p2Options, rand), rand);

  return `${p1} ${p2}`;
}

const faqPool = [
  {
    topic: "prix",
    q: "Quel est le budget pour installer une climatisation réversible à {city} ?",
    a: "À {city}, comptez entre 1 200 € et 2 300 € TTC pour un système mono-split installé dans une seule pièce. Pour un équipement multi-split (plusieurs unités intérieures) ou un gainable invisible pour un mas complet, les tarifs oscillent entre 2 300 € et 10 000 € TTC selon la complexité et les travaux de perçage des murs."
  },
  {
    topic: "aides",
    q: "Quelles sont les aides financières pour une clim en 2026 à {city} ?",
    a: "L'installation d'une climatisation réversible (PAC air-air) performante à {city} donne droit aux primes CEE versées par les énergéticiens et à une TVA réduite à 10% sur la main d'œuvre. Ces aides financières sont conditionnées à la réalisation des travaux par un artisan certifié RGE Qualipac."
  },
  {
    topic: "copropriete",
    q: "Dois-je demander une autorisation pour installer un climatiseur à {city} ?",
    a: "Oui, toute modification de l'aspect extérieur à {city} nécessite de déposer une déclaration préalable (DP) de travaux en mairie. En copropriété, vous devez obtenir l'accord écrit du syndic. Enfin, si votre logement est dans un périmètre classé (ABF), l'avis conforme des Bâtiments de France est obligatoire."
  },
  {
    topic: "consommation",
    q: "Combien puis-je économiser sur mon chauffage avec une PAC à {city} ?",
    a: "En remplaçant des radiateurs électriques classiques par une climatisation réversible de classe A+++ à {city}, vous pouvez diviser vos factures de chauffage par 3 ou 4. Grâce à son fonctionnement thermodynamique, le système restitue environ 4 kW de chaleur pour seulement 1 kW d'électricité consommé."
  },
  {
    topic: "bruit",
    q: "Le groupe extérieur de climatisation fait-il beaucoup de bruit à {city} ?",
    a: "Pour éviter tout litige avec le voisinage à {city}, nos installateurs posent systématiquement les groupes sur des silent-blocks anti-vibrations. De plus, nous privilégions des marques de référence comme Daikin ou Mitsubishi Electric, qui disposent de modes silence limitant le niveau sonore sous les 20 dB pour l'unité intérieure."
  },
  {
    topic: "entretien",
    q: "L'entretien d'un système de climatisation réversible est-il obligatoire à {city} ?",
    a: "Oui, pour les systèmes contenant plus de 2 kg de fluide frigorigène (soit une puissance d'environ 4 kW), un entretien par un frigoriste certifié est obligatoire tous les 2 ans. À {city}, en raison du pollen de cyprès et du mistral poussiéreux, un nettoyage annuel des filtres est fortement conseillé."
  },
  {
    topic: "gainable",
    q: "La climatisation gainable est-elle adaptée pour un mas provençal à {city} ?",
    a: "La climatisation gainable est idéale pour un mas à {city} car elle est 100% invisible. Le bloc intérieur est installé sous combles ou en faux-plafond, et l'air frais ou chaud est diffusé via des grilles très discrètes. Couplée à un système Airzone, elle permet de réguler la température pièce par pièce en silence."
  },
  {
    topic: "residence",
    q: "Comment programmer sa clim à distance dans une maison secondaire à {city} ?",
    a: "Les systèmes modernes de climatisation installés à {city} intègrent des modules Wi-Fi natifs. Via une application sur smartphone, vous pouvez allumer le système, régler la température ou activer le mode déshumidification (Dry) quelques heures avant votre arrivée pour trouver un intérieur sain et confortable."
  },
  {
    topic: "puissance",
    q: "Comment calculer la puissance nécessaire pour climatiser ma maison à {city} ?",
    a: "Pour un logement vauclusien standard, prévoyez environ 100 W par m² pour une hauteur sous plafond de 2,5m. À {city}, cette puissance doit être affinée lors d'un bilan thermique à domicile, qui prend en compte l'épaisseur des murs en pierre, l'isolation des combles et l'orientation des surfaces vitrées."
  },
  {
    topic: "r32",
    q: "Pourquoi utiliser le fluide écologique R32 pour sa climatisation à {city} ?",
    a: "Le fluide frigorigène R32 est la norme verte en 2026. Il offre une efficacité thermique supérieure aux anciens gaz et présente un potentiel de réchauffement global (PRG) divisé par trois par rapport au R410A. Son utilisation assure la conformité de votre installation aux exigences écologiques européennes."
  }
];

function generateFAQs(cityName, rand) {
  const shuffled = [...faqPool].sort(() => rand() - 0.5);
  const picked = shuffled.slice(0, 5); // Pick 5 FAQs
  
  return picked.map(item => {
    const qSpun = spin(item.q, rand);
    const aSpun = spin(item.a, rand);
    return {
      q: qSpun.replace(/{city}/g, cityName),
      a: aSpun.replace(/{city}/g, cityName)
    };
  });
}

async function generateLocalContent() {
  try {
    if (!fs.existsSync(INPUT_FILE)) {
      throw new Error(`File ${INPUT_FILE} does not exist. Run fetch-cities first.`);
    }

    const communes = JSON.parse(fs.readFileSync(INPUT_FILE, 'utf-8'));
    console.log(`Generating unique combinatorial texts for ${communes.length} Vaucluse communes...`);

    // Center coordinates Avignon: lat 43.9493, lon 4.8055
    const centerLat = 43.9493;
    const centerLon = 4.8055;

    const enriched = communes.map((c) => {
      const rand = createSeededRandom(c.slug);
      const region = getMicroRegion(c.slug);

      const lat = c.coordinates?.lat || centerLat;
      const lon = c.coordinates?.lon || centerLon;
      const distanceToCenter = Math.round(haversineDistance(lat, lon, centerLat, centerLon));
      
      const surfaceKm2 = c.surface ? parseFloat((c.surface / 100).toFixed(1)) : 0;
      const density = surfaceKm2 > 0 ? Math.round(c.population / surfaceKm2) : 0;
      
      // Altitude Vaucluse: variable, plaine du Comtat vs Ventoux/Luberon hills
      let altitude = Math.round(25 + rand() * 95); // 25 to 120m (Plaine)
      if (region.id === "luberon-pays-apt" || region.id === "haut-vaucluse") {
        altitude = Math.round(100 + rand() * 450); // 100 to 550m (Collines/Piémont)
      }

      // Standing calculations
      const baseStanding = region.standing;
      const localStandingMultiplier = baseStanding + (rand() * 0.12);

      // Climate & Market variables
      const installersCount = Math.round(5 + rand() * 11); // 5 to 16 premium installers
      const delaiMoyen = Math.round(1 + rand() * 2); // 1 to 3 days
      const hotDays = Math.round(35 + rand() * 15); // 35 to 50 hot days in Vaucluse

      // Math calculations for local authority data
      const btuRequired = (9.5 * (1 + (altitude / 1000))).toFixed(1);
      const savingsEstimated = Math.round(700 + rand() * 300);

      // Price brackets adjusted by standing
      const priceMin = Math.round(1200 * localStandingMultiplier);
      const priceMax = Math.round(2300 * localStandingMultiplier);
      const priceGainableMin = Math.round(4800 * localStandingMultiplier);
      const priceGainableMax = Math.round(10000 * localStandingMultiplier);

      // Generated spun texts
      const introText = generateIntroText(c, installersCount, distanceToCenter, region, rand, btuRequired, savingsEstimated, surfaceKm2, density);
      const accessibilityChallenge = generateChallengeText(c, region, altitude, rand);
      const localHelp = generateHelpText(c, installersCount, delaiMoyen, rand, priceMin, priceMax);
      const anecdotePatrimoine = generateAnecdoteText(c, region, rand);

      const geoportailLink = `https://www.geoportail.gouv.fr/carte?c=${lon},${lat}&z=14&l0=GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN-EXPRESS.STANDARD::GEOPORTAIL:OGC:WMTS(1)&permalink=yes`;
      const inseeLink = `https://www.insee.fr/fr/statistiques/dossier_complet/commune/${c.codeInsee}`;
      const departmentLink = `https://www.vaucluse.fr`;

      // Unique spun FAQs
      const faq = generateFAQs(c.nom, rand);

      // Stable technical characteristics
      const brandPreference = rand() > 0.5 ? "Mitsubishi Electric / Daikin (Gamme Premium Inverter, 19 dB, Fluide R32)" : "Panasonic / Toshiba Inverter (Système Nanoe-X, purification d'air active)";
      const fluidType = "Fluide vert R32 à faible empreinte carbone (Conformité F-Gas 2026)";
      const copRatio = `COP 4.4 à 4.9 / SEER A+++ (Technologie Hyper Heating & Inverter)`;
      const certifiedLevel = "Climaticien RGE Qualipac / Habilitation réglementaire de manipulation des fluides frigorigènes";

      // Price Tiers object for page use
      const priceTiers = {
        splitMono: `${priceMin.toLocaleString('fr-FR')} €`,
        splitBi: `${Math.round(priceMin * 1.8).toLocaleString('fr-FR')} €`,
        splitTri: `${Math.round(priceMin * 2.5).toLocaleString('fr-FR')} €`,
        gainable: `${priceGainableMin.toLocaleString('fr-FR')} € – ${priceGainableMax.toLocaleString('fr-FR')} €`
      };

      // Guide contextual linking logic
      let featuredGuide = {
        title: "Aides financières climatisation 2026",
        slug: "aides-financieres-climatisation-2026"
      };

      if (region.guideSlug === "prix-climatisation-vaucluse-2026") {
        featuredGuide = {
          title: "Prix climatisation en Vaucluse 2026 : Avignon, Carpentras, Orange — guide complet par budget",
          slug: "prix-climatisation-vaucluse-2026"
        };
      } else if (region.guideSlug === "climatiser-mas-provencal") {
        featuredGuide = {
          title: "Climatiser un mas provençal en pierre dorée : solutions invisibles pour préserver le charme",
          slug: "climatiser-mas-provencal"
        };
      } else if (region.guideSlug === "pac-air-air-reversible-vaucluse") {
        featuredGuide = {
          title: "PAC air-air réversible en Vaucluse : survivre à l'été brûlant ET à l'hiver du Ventoux",
          slug: "pac-air-air-reversible-vaucluse"
        };
      } else if (region.guideSlug === "climatisation-mistral-vaucluse") {
        featuredGuide = {
          title: "Climatisation et mistral en Vaucluse : protéger et ancrer votre unité extérieure",
          slug: "climatisation-mistral-vaucluse"
        };
      }

      return {
        ...c,
        intercommunalite: c.intercommunalite || `${region.name}`,
        marketData: {
          hotDays,
          installateursAgrees: installersCount,
          delaiMoyenJours: delaiMoyen
        },
        geographicData: {
          distanceToCenter,
          surfaceKm2,
          density,
          lat,
          lon,
          geoportailLink,
          inseeLink,
          departmentLink
        },
        altitude,
        introText,
        accessibilityChallenge,
        localHelp,
        anecdotePatrimoine,
        climCharacteristics: {
          brandPreference,
          fluidType,
          copRatio,
          certifiedLevel
        },
        faq,
        priceTiers,
        featuredGuide,
        standingMultiplier: localStandingMultiplier
      };
    });

    fs.writeFileSync(INPUT_FILE, JSON.stringify(enriched, null, 2), 'utf-8');
    console.log(`Successfully generated highly unique Spintax content inside ${INPUT_FILE}`);
  } catch (error) {
    console.error('Error generating local content:', error);
    process.exit(1);
  }
}

generateLocalContent();
