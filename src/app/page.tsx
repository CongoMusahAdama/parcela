import { LandingHome } from "@/components/home/LandingHome";

/** Tells Google that Parcela is a delivery business, for the search listing. */
const BUSINESS_JSON = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: "Parcela",
  description:
    "Same-day delivery service for businesses and online sellers in Ghana. Pickup from your shop or home, delivery to your customer's door, with live tracking.",
  url: "https://www.useparcela.com",
  logo: "https://www.useparcela.com/icons/icon-512.png",
  image: "https://www.useparcela.com/icons/icon-512.png",
  telephone: "+233509154727",
  priceRange: "GHS 30 to GHS 110",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Sekondi-Takoradi",
    addressRegion: "Western Region",
    addressCountry: "GH",
  },
  areaServed: ["Sekondi-Takoradi", "Accra", "Kumasi", "Cape Coast", "Ghana"],
});

export default function HomePage() {
  return (
    <div className="landing-site">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: BUSINESS_JSON }} />
      <LandingHome />
    </div>
  );
}
