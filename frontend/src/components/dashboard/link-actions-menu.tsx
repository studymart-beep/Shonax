"use client";

import Link from "next/link";
import { useState } from "react";
import { disablePaymentLinkAction } from "@/app/actions/payment-links";
import { DotsIcon } from "@/components/ui/icons";

export function LinkActionsMenu({
  linkId,
  title,
  detailHref,
  editHref,
  canDisable,
}: {
  linkId: string;
  title: string;
  detailHref: string;
  editHref: string;
  canDisable: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${title}`}
        onClick={() => setOpen((value) => !value)}
        className="flex h-9 w-9 items-center justify-center rounded-full text-ink/60 transition-colors hover:bg-ivory hover:text-brand-text"
      >
        <DotsIcon className="h-5 w-5" />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close actions menu"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-10 cursor-default bg-transparent"
          />
          <div
            role="menu"
            aria-label={`Actions for ${title}`}
            className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-2xl border border-line bg-white py-1.5 shadow-[0_24px_50px_-24px_rgba(16,61,50,0.45)]"
          >
            <Link
              href={detailHref}
              role="menuitem"
              className="block px-4 py-2.5 text-sm font-medium text-ink/75 hover:bg-ivory hover:text-brand-text"
            >
              View details
            </Link>
            <Link
              href={editHref}
              role="menuitem"
              className="block px-4 py-2.5 text-sm font-medium text-ink/75 hover:bg-ivory hover:text-brand-text"
            >
              Edit link
            </Link>
            {canDisable ? (
              <form action={disablePaymentLinkAction}>
                <input type="hidden" name="id" value={linkId} />
                <button
                  type="submit"
                  role="menuitem"
                  className="block w-full px-4 py-2.5 text-left text-sm font-medium text-accent-strong hover:bg-accent/[0.06]"
                >
                  Disable link
                </button>
              </form>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
