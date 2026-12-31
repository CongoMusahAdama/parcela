/**
 * Parcela rider terms. Change RIDER_TERMS_VERSION whenever the text changes:
 * every rider is then asked to accept the new version before their next order.
 * Keep it in step with RIDER_TERMS_VERSION in backend/src/deliveries/rider-steps.ts.
 */
export const RIDER_TERMS_VERSION = "2027-01-01";
export const RIDER_TERMS_DATE = "31 December 2026";

export type TermsSection = { title: string; points: string[] };

export const RIDER_TERMS: TermsSection[] = [
  {
    title: "1. About these terms",
    points: [
      "These terms are between you and Parcela, a delivery service in Ghana. They apply every time you use the Parcela Rider app or deliver for Parcela.",
      "You deliver as an independent rider. You choose when you go online, and you are not a Parcela employee.",
    ],
  },
  {
    title: "2. Joining and staying active",
    points: [
      "Everything you give us must be true and your own: your Ghana Card, riding licence (Class A), motorbike papers, MoMo number and guarantor.",
      "You must have at least 1 year of riding experience and a motorbike you are allowed to use.",
      "You must upload a police clearance report within 30 days of approval. If you don't, your account is paused until you do.",
      "Keep your licence, insurance and roadworthy certificate up to date. We remind you before they expire. An expired document pauses your account.",
      "Before each shift the app checks your face, so only you can deliver with your account. Never let anyone else use it.",
    ],
  },
  {
    title: "3. What you earn",
    points: [
      "For every completed delivery you get 90% of the delivery fee in your Parcela wallet. Parcela keeps 10%.",
      "If Parcela changes its share, we tell you in the app at least 14 days before. The change only applies to new deliveries.",
      "After you tap Delivered, Parcela calls the customer to check that the parcel arrived. When that is confirmed and the customer has paid, Parcela sends your share to your MoMo number. You don't have to ask for it, and sending it is free.",
      "The smallest amount we can send is GHS 10. Anything less stays in your wallet until you reach GHS 10. You can also withdraw GHS 10 or more yourself at any time.",
      "If the MoMo network or our payment company is slow or down, the money stays in your wallet and we send it as soon as we can.",
      "Money is only sent to the MoMo number registered in your own name. Changing it needs Parcela's approval.",
      "You can't withdraw while you owe Parcela money.",
    ],
  },
  {
    title: "4. Customer payments",
    points: [
      "Customers pay Parcela online through Paystack, by MoMo or card, normally when they buy. You do not collect money from customers.",
      "Never ask a customer for cash, or for MoMo to your own number. If someone offers you money, don't take it. Call Parcela.",
      "The only exception is when Parcela has agreed it for that order and the app shows an amount to collect. Collect only that amount, and record it in the app before you hand over the parcel.",
      "That money belongs to Parcela. Hand it in the same day, and within 24 hours at the latest, by MoMo or at the Parcela office. You may never hold more than GHS 500 of it.",
      "If you don't hand it in on time, you get no new orders, and Parcela may contact your guarantor. Your guarantor agrees to pay any money you collect for Parcela and don't hand in.",
    ],
  },
  {
    title: "5. Doing deliveries",
    points: [
      "Only collect a parcel when the shop confirms the pickup code, and only hand it to the customer or the person they name. Tap Delivered only after you have handed it over.",
      "Keep parcels closed, clean, dry and safe. Never open a customer's parcel.",
      "Carry parcels in your delivery box or bag, closed and tied down. Never carry a parcel in your hand, on your lap or on the handlebars.",
      "Don't take a parcel that is too big or too heavy to ride safely with, or that is leaking or badly packed. Call Parcela first.",
      "Never carry cash parcels, illegal drugs, weapons, explosives, flammable items, live animals or stolen goods. If you suspect one, stop and call Parcela.",
      "Go straight from pickup to the customer. Don't carry passengers or other goods while delivering.",
      "If you can't deliver, follow the steps in the app and call Parcela. Parcela decides what happens to the fee for failed or returned deliveries and shows it in the app.",
    ],
  },
  {
    title: "6. Protective gear",
    points: [
      "Wear a proper motorbike helmet with the strap fastened on every trip, however short.",
      "Wear your reflective vest, closed shoes or boots, and long trousers whenever you deliver. Use a raincoat in the rain.",
      "Replace a helmet that is cracked or has been in a crash. No helmet or no vest means no deliveries that day.",
    ],
  },
  {
    title: "7. Riding safely",
    points: [
      "Obey Ghana's road traffic laws: keep to the speed limit, stop at red lights, never ride against traffic or on pavements, and overtake only when it is safe.",
      "Never ride after drinking alcohol or taking drugs, or when you are ill or too tired.",
      "Never hold or type on your phone while riding. Stop somewhere safe first.",
      "Check your brakes, tyres, lights, indicators, horn and mirrors before you go online each day. Don't ride a bike that is not safe.",
      "Safety comes before speed. Delivery times are estimates, and Parcela will never punish you for slowing down or stopping because of rain, floods or danger. Just tell us.",
    ],
  },
  {
    title: "8. If there is an accident",
    points: [
      "Stop, get to safety and help anyone who is hurt. Call 112 for an ambulance, the police or the fire service.",
      "Call Parcela as soon as you are safe, and the same day at the latest. If you can't, ask someone to call for you.",
      "Report the accident to the police and to your insurance company. Never leave the scene to avoid this.",
      "Take photos of the place, the vehicles and the parcel, and write down the names and numbers of the other people and witnesses.",
      "Don't agree to pay anyone, or make promises, on Parcela's behalf. Give Parcela a true account and copies of the police and insurance papers.",
      "Don't take new orders until you and your bike are fit to ride and Parcela has cleared you.",
    ],
  },
  {
    title: "9. Insurance and responsibility",
    points: [
      "Your motorbike is yours to look after. You pay for its fuel, repairs, roadworthy certificate and insurance.",
      "You must have valid motor insurance at all times. Tell your insurer that you use the bike for deliveries, and make sure the policy covers it.",
      "Parcela does not insure you or your motorbike. We advise you to have personal accident cover and active NHIS membership.",
      "You are responsible for how you ride. Traffic fines, and injury or damage caused because you rode carelessly, broke the law or broke these terms, are for you and your insurer to settle, not Parcela.",
      "If someone claims money from Parcela because you rode carelessly, broke the law or broke these terms, you agree to pay back what Parcela reasonably had to pay.",
      "Nothing here removes a responsibility that the law puts on Parcela, or your right to claim for harm that Parcela itself caused.",
    ],
  },
  {
    title: "10. Conduct",
    points: [
      "Be polite to shops and customers. Never ask a customer for extra money.",
      "Customers' names, phone numbers and addresses are only for the delivery. Don't keep, share or use them for anything else.",
    ],
  },
  {
    title: "11. Lost or damaged parcels",
    points: [
      "Report any accident, loss or damage to Parcela straight away.",
      "If a parcel is lost or damaged because you didn't follow these terms, Parcela looks into it with you and may take the cost from your wallet.",
    ],
  },
  {
    title: "12. Your account",
    points: [
      "Riding without a helmet, riding after alcohol or drugs, dangerous riding, or hiding an accident can end your account at once.",
      "Parcela may pause or suspend your account if you break these terms, a document expires, you owe Parcela money, or customers report serious problems. We tell you why.",
      "You can stop riding for Parcela at any time. Hand in any money you owe Parcela first, and we pay out the rest of your wallet.",
    ],
  },
  {
    title: "13. Your information",
    points: [
      "We use your documents and face photo only to confirm who you are and to keep riders and customers safe. They are stored encrypted, and only the Parcela team can see them.",
      "While you're online, the app uses your location to give you orders and show customers where their parcel is.",
      "We share your details only with the services we need to run Parcela, such as our SMS and payment providers, or when the law requires it.",
    ],
  },
  {
    title: "14. Changes and contact",
    points: [
      "If we change these terms, we show you the new version in the app, and you accept it before your next order.",
      "These terms follow the laws of Ghana.",
      "Questions? Call or WhatsApp Parcela on 053 635 3665.",
    ],
  },
];
