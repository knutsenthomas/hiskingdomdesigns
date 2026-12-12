// Midlertidig julemelding: bestillingsfristen for levering før jul var 11. desember 2026.
// Meldingen skjules automatisk fra 25. desember 2026 kl. 00:00 (norsk tid).
export const CHRISTMAS_NOTICE_ENDS_AT = Date.parse('2026-12-25T00:00:00+01:00');

export const CHRISTMAS_NOTICE_TEXT = {
  no: {
    banner: 'For å rekke frem til jul måtte bestillingen være lagt inn før 11. desember. Bestiller du nå, sender vi den så fort vi kan.',
    cart: 'Fristen for å rekke jul var 11. desember, så vi kan ikke love levering før jul. Men vi sender bestillingen din så fort vi kan.',
    close: 'Lukk melding',
  },
  en: {
    banner: 'To arrive before Christmas, orders had to be placed before 11 December. If you order now, we will ship it as quickly as we can.',
    cart: 'The deadline for Christmas delivery was 11 December, so we cannot promise delivery before Christmas. But we will ship your order as quickly as we can.',
    close: 'Close message',
  },
  es: {
    banner: 'Para llegar antes de Navidad, los pedidos debían hacerse antes del 11 de diciembre. Si haces tu pedido ahora, lo enviaremos lo antes posible.',
    cart: 'El plazo para recibir el pedido antes de Navidad era el 11 de diciembre, así que no podemos garantizar la entrega antes de Navidad. Pero enviaremos tu pedido lo antes posible.',
    close: 'Cerrar mensaje',
  },
};

export function isChristmasNoticeActive(now = Date.now()) {
  return now < CHRISTMAS_NOTICE_ENDS_AT;
}

export function getChristmasNoticeText(language) {
  return CHRISTMAS_NOTICE_TEXT[language] || CHRISTMAS_NOTICE_TEXT.no;
}
