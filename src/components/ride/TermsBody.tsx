import { RIDER_TERMS, RIDER_TERMS_DATE } from "@/lib/rider-terms";

/** The rider terms, laid out for reading on a phone. */
export function TermsBody() {
  return (
    <div className="space-y-6">
      <p className="text-[13px] text-r-fg/50">Version of {RIDER_TERMS_DATE}</p>
      {RIDER_TERMS.map((section) => (
        <section key={section.title}>
          <h2 className="font-display text-[17px] font-semibold">{section.title}</h2>
          <ul className="mt-2 space-y-2">
            {section.points.map((p) => (
              <li key={p} className="flex gap-2.5 text-[15px] leading-relaxed text-r-fg/75">
                <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-leaf" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
