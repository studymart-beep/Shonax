import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { ShieldCheckIcon } from "@/components/ui/icons";

export type LegalSection = {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

/**
 * Shared shell for the customer-facing legal pages. Uses the existing public
 * design language (ivory page, white card, brand headings) without inventing
 * a new visual system.
 */
export function LegalPage({
  title,
  eyebrow,
  updated,
  intro,
  sections,
  footerNote,
}: {
  title: string;
  eyebrow: string;
  updated: string;
  intro: string[];
  sections: LegalSection[];
  footerNote?: string;
}) {
  return (
    <div className="bg-ivory">
      <div className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/60">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            {eyebrow}
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-brand-text sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 text-xs font-medium text-ink/55">
            Last updated: {updated}
          </p>
          <div className="mt-5 space-y-3 text-sm leading-7 text-ink/70">
            {intro.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>

        <nav
          aria-label="On this page"
          className="mt-8 rounded-2xl border border-line bg-white p-4 sm:p-5"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">
            On this page
          </p>
          <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {sections.map((section, index) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-brand-text underline-offset-4 hover:underline"
                >
                  {index + 1}. {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="mt-8 space-y-4">
          {sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-heading`}
              className="scroll-mt-24 rounded-2xl border border-line bg-white p-5 sm:p-7"
            >
              <h2
                id={`${section.id}-heading`}
                className="text-lg font-bold tracking-[-0.01em] text-brand-text"
              >
                {index + 1}. {section.title}
              </h2>
              {section.paragraphs?.map((paragraph) => (
                <p
                  key={paragraph}
                  className="mt-3 text-sm leading-7 text-ink/70"
                >
                  {paragraph}
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 ? (
                <ul className="mt-3 space-y-2 pl-5 text-sm leading-7 text-ink/70">
                  {section.bullets.map((bullet) => (
                    <li key={bullet} className="list-disc">
                      {bullet}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </article>

        {footerNote ? (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-line bg-white p-5 text-sm leading-7 text-ink/70">
            <ShieldCheckIcon className="mt-1 h-4 w-4 shrink-0 text-brand-text" />
            <p>{footerNote}</p>
          </div>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <Link
            href={ROUTES.terms}
            className="font-semibold text-brand-text underline-offset-4 hover:underline"
          >
            Terms and Conditions
          </Link>
          <Link
            href={ROUTES.privacy}
            className="font-semibold text-brand-text underline-offset-4 hover:underline"
          >
            Privacy Policy
          </Link>
          <Link
            href={ROUTES.home}
            className="text-ink/60 underline-offset-4 hover:underline"
          >
            Back to SHONAX home
          </Link>
        </div>
      </div>
    </div>
  );
}
