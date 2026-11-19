/**
 * carosaez.cl · crea la campaña de búsqueda «Search · Joyas» (8-nov-2026).
 * Pegar en Google Ads → Herramientas → Acciones masivas → Secuencias de comandos. Primero «Vista previa»; si el registro dice
 * «LISTO», pulsar «Ejecutar». Todo se crea en una sola operación: si algo falla, no se crea nada.
 * Si la campaña ya existe, el script no hace nada (no duplica).
 */
var CONFIG = {
  "customerId": "5439544854",
  "campaignName": "Search · Joyas",
  "dailyBudgetClp": 6000,
  "maxCpcClp": 300,
  "groups": [
    {
      "name": "Collares",
      "url": "https://carosaez.cl/joyas/categoria/collares",
      "path1": "Collares",
      "path2": "Bano-de-Oro",
      "headlines": [
        "Collares con Baño de Oro 18k",
        "Collares de Acero Quirúrgico",
        "Acero 316L Hipoalergénico",
        "También en Plata 925",
        "Baño de Oro 18k de 5 Micras",
        "Collares Desde $14.990",
        "Corazón, Estrellas, Gota y Más",
        "Cambios en 30 Días",
        "Compra Online Hoy",
        "Envío Gratis Sobre $40.000",
        "Caja de Regalo Incluida",
        "Garantía de 6 Meses",
        "Pago Seguro con Webpay",
        "Envíos a Todo Chile",
        "Caro Sáez Joyas"
      ],
      "descriptions": [
        "Collares con baño de oro 18k de 5 micras, en acero quirúrgico 316L o plata 925.",
        "Envío gratis sobre $40.000, caja de regalo incluida y cambios en 30 días.",
        "Despacho en 1 a 2 días hábiles a todo Chile. Paga seguro con Webpay.",
        "Corazones, estrellas, gotas y cruces delicadas para usar todos los días."
      ],
      "keywords": [
        "collar con baño de oro 18k",
        "collar baño de oro mujer",
        "collar acero quirúrgico mujer",
        "collar acero quirúrgico dorado",
        "collar hipoalergénico",
        "collar plata 925 baño de oro",
        "collar dorado mujer",
        "collar corazón dorado",
        "collar estrella mujer",
        "collar minimalista mujer",
        "collar delicado mujer",
        "collar con dije mujer"
      ]
    },
    {
      "name": "Aros",
      "url": "https://carosaez.cl/joyas/categoria/aros",
      "path1": "Aros",
      "path2": "Bano-de-Oro",
      "headlines": [
        "Aros con Baño de Oro 18k",
        "Aros de Acero Quirúrgico",
        "Aros Hipoalergénicos",
        "Acero Quirúrgico 316L",
        "Topos, Argollas y Colgantes",
        "Aros Pequeños y Delicados",
        "Aros Desde $12.990",
        "Baño de Oro 18k de 5 Micras",
        "Compra Online Hoy",
        "Envío Gratis Sobre $40.000",
        "Caja de Regalo Incluida",
        "Garantía de 6 Meses",
        "Pago Seguro con Webpay",
        "Envíos a Todo Chile",
        "Caro Sáez Joyas"
      ],
      "descriptions": [
        "Aros de acero quirúrgico 316L con baño de oro 18k de 5 micras. Hipoalergénicos.",
        "Topos, argollas y colgantes con circonias y cristales. Desde $12.990.",
        "Envío gratis sobre $40.000 y caja de regalo incluida. Garantía de 6 meses.",
        "Paga seguro con Webpay. Despacho en 1 a 2 días hábiles a todo Chile."
      ],
      "keywords": [
        "aros de acero quirúrgico",
        "aros acero quirúrgico dorados",
        "aros hipoalergénicos",
        "aros hipoalergénicos mujer",
        "aros con baño de oro 18k",
        "aros dorados mujer",
        "aros pequeños mujer",
        "aros topos acero",
        "argollas pequeñas acero",
        "argollas doradas mujer",
        "aros estrella mujer",
        "aros corazón mujer"
      ]
    },
    {
      "name": "Kits de aros y regalos",
      "url": "https://carosaez.cl/joyas/categoria/sets",
      "path1": "Kits",
      "path2": "Regalo",
      "headlines": [
        "Kits de 3 Pares de Aros",
        "3 Pares de Topos de Cristal",
        "Plata 925 y Oro Blanco 18k",
        "Kits Desde $19.990",
        "Llega Lista para Regalar",
        "Sin Precios en la Caja",
        "Regalo para Mamá o Amiga",
        "Luma Te Ayuda a Elegir",
        "Compra Online Hoy",
        "Envío Gratis Sobre $40.000",
        "Caja de Regalo Incluida",
        "Garantía de 6 Meses",
        "Pago Seguro con Webpay",
        "Envíos a Todo Chile",
        "Caro Sáez Joyas"
      ],
      "descriptions": [
        "Kits de tres pares de topos de cristal, en plata 925 con baño de oro blanco 18k.",
        "Llega en nuestra caja firma, sin precios: la boleta va solo a tu correo.",
        "¿No sabes qué regalar? Luma, nuestra asesora con IA, te ayuda a elegir.",
        "Envío gratis sobre $40.000. Paga con Webpay; despacho en 1 a 2 días hábiles."
      ],
      "keywords": [
        "set de aros",
        "kit de aros",
        "set de aros regalo",
        "set de topos",
        "aros de cristal mujer",
        "regalo joya mujer",
        "joya para regalar",
        "regalo para mamá joya",
        "regalo para amiga joyas",
        "regalo cumpleaños mujer joya",
        "kit de joyas regalo",
        "joyas para regalar mujer"
      ]
    },
    {
      "name": "Joyería online",
      "url": "https://carosaez.cl/joyas",
      "path1": "Joyas",
      "path2": "Chile",
      "headlines": [
        "Joyas con Baño de Oro 18k",
        "Joyería Online en Chile",
        "Acero Quirúrgico y Plata 925",
        "Acero 316L Hipoalergénico",
        "Aros, Collares y Kits",
        "Desde $12.990",
        "Baño de Oro 18k de 5 Micras",
        "Luma Te Ayuda a Elegir",
        "Compra Online Hoy",
        "Envío Gratis Sobre $40.000",
        "Caja de Regalo Incluida",
        "Garantía de 6 Meses",
        "Pago Seguro con Webpay",
        "Envíos a Todo Chile",
        "Caro Sáez Joyas"
      ],
      "descriptions": [
        "Aros, collares y kits con baño de oro 18k, en acero quirúrgico 316L o plata 925.",
        "Envío gratis sobre $40.000, caja de regalo incluida y garantía de 6 meses.",
        "Paga seguro con Webpay. Despachamos en 1 a 2 días hábiles a todo Chile.",
        "¿Dudas con el regalo? Luma, nuestra asesora con IA, te ayuda a elegir."
      ],
      "keywords": [
        "joyería online chile",
        "joyas de acero quirúrgico chile",
        "joyas acero quirúrgico mujer",
        "tienda de joyas online",
        "comprar joyas online chile",
        "joyas para mujer online",
        "joyas baño de oro 18k",
        "joyas doradas mujer"
      ]
    }
  ],
  "negatives": [
    "gratis",
    "segunda mano",
    "usado",
    "usados",
    "por mayor",
    "mayorista",
    "mayoristas",
    "curso",
    "cursos",
    "taller",
    "como hacer",
    "hacer",
    "fabricar",
    "molde",
    "tutorial",
    "reparar",
    "reparación",
    "significado",
    "oro macizo",
    "oro 18 kilates",
    "oro 18k macizo",
    "oro puro",
    "diamante",
    "diamantes",
    "pandora",
    "tous",
    "swarovski",
    "ripley",
    "falabella",
    "paris.cl",
    "aliexpress",
    "shein",
    "temu",
    "mercado libre",
    "mercadolibre",
    "hombre",
    "niño",
    "niña",
    "piercing",
    "reloj",
    "relojes",
    "trabajo",
    "empleo",
    "anillo",
    "anillos",
    "pulsera",
    "pulseras",
    "tobillera",
    "matrimonio",
    "compromiso",
    "novia"
  ],
  "sitelinks": [
    [
      "Envíos y cambios",
      "https://carosaez.cl/envios-y-cambios"
    ],
    [
      "Guía de tallas",
      "https://carosaez.cl/guia-de-tallas"
    ],
    [
      "Kits de regalo",
      "https://carosaez.cl/joyas/categoria/sets"
    ],
    [
      "Centro de ayuda",
      "https://carosaez.cl/ayuda"
    ]
  ],
  "callouts": [
    "Envío gratis sobre 40 mil",
    "Caja de regalo incluida",
    "Garantía de 6 meses",
    "Pago seguro con Webpay",
    "Envíos a todo Chile",
    "Baño de oro 18k"
  ]
};

function main() {
  var cid = AdsApp.currentAccount().getCustomerId().replace(/-/g, '');
  if (cid !== CONFIG.customerId) {
    Logger.log('ALTO: este script es para la cuenta 543-954-4854 y estás en ' + AdsApp.currentAccount().getCustomerId() +
      ' («' + AdsApp.currentAccount().getName() + '»). No se creó nada. Entra a la cuenta 543-954-4854 y crea el script ahí.');
    return;
  }
  var existing = AdsApp.search("SELECT campaign.id FROM campaign WHERE campaign.name = '" + CONFIG.campaignName + "' AND campaign.status != 'REMOVED'");
  if (existing.hasNext()) {
    Logger.log('La campaña «' + CONFIG.campaignName + '» ya existe: no se crea de nuevo.');
    return;
  }

  var tmp = -1;
  var next = function () { return tmp--; };
  var micros = function (clp) { return String(clp * 1000000); };
  var ops = [];

  var budget = 'customers/' + cid + '/campaignBudgets/' + next();
  ops.push({ campaignBudgetOperation: { create: {
    resourceName: budget, name: CONFIG.campaignName + ' · presupuesto', amountMicros: micros(CONFIG.dailyBudgetClp),
    deliveryMethod: 'STANDARD', explicitlyShared: false } } });

  var campaign = 'customers/' + cid + '/campaigns/' + next();
  ops.push({ campaignOperation: { create: {
    resourceName: campaign, name: CONFIG.campaignName, status: 'ENABLED', advertisingChannelType: 'SEARCH', campaignBudget: budget,
    targetSpend: { cpcBidCeilingMicros: micros(CONFIG.maxCpcClp) },
    networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false, targetPartnerSearchNetwork: false },
    geoTargetTypeSetting: { positiveGeoTargetType: 'PRESENCE', negativeGeoTargetType: 'PRESENCE' },
    containsEuPoliticalAdvertising: 'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING' } } });

  // Chile (2152) y español (1003).
  ops.push({ campaignCriterionOperation: { create: { campaign: campaign, location: { geoTargetConstant: 'geoTargetConstants/2152' } } } });
  ops.push({ campaignCriterionOperation: { create: { campaign: campaign, language: { languageConstant: 'languageConstants/1003' } } } });
  CONFIG.negatives.forEach(function (text) {
    ops.push({ campaignCriterionOperation: { create: { campaign: campaign, negative: true, keyword: { text: text, matchType: 'BROAD' } } } });
  });

  CONFIG.groups.forEach(function (g) {
    var adGroup = 'customers/' + cid + '/adGroups/' + next();
    ops.push({ adGroupOperation: { create: { resourceName: adGroup, campaign: campaign, name: g.name, status: 'ENABLED', type: 'SEARCH_STANDARD' } } });
    g.keywords.forEach(function (text) {
      ['PHRASE', 'EXACT'].forEach(function (matchType) {
        ops.push({ adGroupCriterionOperation: { create: { adGroup: adGroup, status: 'ENABLED', keyword: { text: text, matchType: matchType } } } });
      });
    });
    ops.push({ adGroupAdOperation: { create: { adGroup: adGroup, status: 'ENABLED', ad: {
      finalUrls: [g.url],
      responsiveSearchAd: {
        headlines: g.headlines.map(function (text) { return { text: text }; }),
        descriptions: g.descriptions.map(function (text) { return { text: text }; }),
        path1: g.path1, path2: g.path2 } } } } });
  });

  CONFIG.sitelinks.forEach(function (s) {
    var asset = 'customers/' + cid + '/assets/' + next();
    ops.push({ assetOperation: { create: { resourceName: asset, sitelinkAsset: { linkText: s[0] }, finalUrls: [s[1]] } } });
    ops.push({ campaignAssetOperation: { create: { campaign: campaign, asset: asset, fieldType: 'SITELINK' } } });
  });
  CONFIG.callouts.forEach(function (text) {
    var asset = 'customers/' + cid + '/assets/' + next();
    ops.push({ assetOperation: { create: { resourceName: asset, calloutAsset: { calloutText: text } } } });
    ops.push({ campaignAssetOperation: { create: { campaign: campaign, asset: asset, fieldType: 'CALLOUT' } } });
  });

  var results = AdsApp.mutateAll(ops, { partialFailure: false });
  var failed = results.filter(function (r) { return !r.isSuccessful(); });
  if (failed.length) {
    Logger.log('ERROR: no se creó nada. Detalle:');
    failed.slice(0, 10).forEach(function (r) { Logger.log(r.getErrorMessages().join(' | ')); });
    return;
  }
  Logger.log('LISTO: ' + results.length + ' elementos creados. Campaña «' + CONFIG.campaignName + '» activa con $' +
    CONFIG.dailyBudgetClp + ' diarios, ' + CONFIG.groups.length + ' grupos de anuncios. Los anuncios quedan «En revisión» hasta que Google los apruebe.');
}
