"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  deletePaymentLinkAction,
  disablePaymentLinkAction,
} from "@/app/actions/payment-links";
import { DotsIcon } from "@/components/ui/icons";
import { DownloadReportDialog } from "@/components/dashboard/download-report-dialog";
import { copyTextWithFallback } from "@/lib/payments/share";
import type { CustomerFieldOption } from "@/lib/payments/report";

const itemClass =
  "block w-full px-4 py-2.5 text-left text-sm font-medium text-ink/75 transition-colors hover:bg-ivory hover:text-brand-text";
const dangerClass =
  "block w-full px-4 py-2.5 text-left text-sm font-medium text-accent-strong transition-colors hover:bg-accent/[0.06]";

type MenuPosition = {
  top?: number;
  bottom?: number;
  right: number;
};

/**
 * Row actions for a payment link.
 *
 * Copy / View use the real share URL. Deactivate only closes checkout:
 * existing payments are never removed. Delete asks for confirmation and the
 * backend refuses to remove links with payment history.
 *
 * The menu uses fixed positioning so it is never clipped by a scrollable
 * table wrapper.
 */
export function LinkActionsMenu({
  linkId,
  title,
  shareUrl,
  detailHref,
  editHref,
  canDeactivate,
  reportCustomerFields,
}: {
  linkId: string;
  title: string;
  shareUrl: string | null;
  detailHref: string;
  editHref: string;
  canDeactivate: boolean;
  reportCustomerFields: CustomerFieldOption[];
}) {
  const [open, setOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      // Scrolling inside the menu itself must not dismiss it.
      if (menuRef.current?.contains(event.target as Node)) return;
      setOpen(false);
      setConfirmingDelete(false);
      setCopyStatus("idle");
    };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  function openMenu() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpwards = spaceBelow < 340 && rect.top > spaceBelow;
      setPosition({
        top: openUpwards ? undefined : rect.bottom + 6,
        bottom: openUpwards ? window.innerHeight - rect.top + 6 : undefined,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
    setOpen(true);
  }

  function closeMenu() {
    setOpen(false);
    setConfirmingDelete(false);
    setCopyStatus("idle");
  }

  async function copyLink() {
    if (!shareUrl) return;
    const ok = await copyTextWithFallback(shareUrl);
    setCopyStatus(ok ? "copied" : "error");
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopyStatus("idle"), 2_000);
  }

  return (
    <div className="shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${title}`}
        onClick={() => (open ? closeMenu() : openMenu())}
        className="flex h-9 w-9 items-center justify-center rounded-full text-ink/60 transition-colors hover:bg-ivory hover:text-brand-text"
      >
        <DotsIcon className="h-5 w-5" />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close actions menu"
            onClick={closeMenu}
            className="fixed inset-0 z-40 cursor-default bg-transparent"
          />
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Actions for ${title}`}
            style={position ?? undefined}
            className="fixed z-[60] max-h-[min(24rem,80vh)] w-52 overflow-y-auto rounded-2xl border border-line bg-white py-1.5 shadow-[0_24px_50px_-24px_rgba(16,61,50,0.45)]"
          >
            {confirmingDelete ? (
              <div className="px-4 py-3">
                <p className="text-sm font-semibold text-ink">Delete this link?</p>
                <p className="mt-1 text-xs leading-5 text-ink/60">
                  This cannot be undone. Links with payment history are kept for
                  financial records and can only be deactivated.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <form action={deletePaymentLinkAction}>
                    <input type="hidden" name="id" value={linkId} />
                    <button
                      type="submit"
                      role="menuitem"
                      className="rounded-full bg-accent-strong px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      Delete permanently
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink/70 transition-colors hover:bg-ivory"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                {shareUrl ? (
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    className={itemClass}
                    onClick={closeMenu}
                  >
                    View Link
                  </a>
                ) : (
                  <span role="menuitem" aria-disabled="true" className={`${itemClass} cursor-not-allowed opacity-50`}>
                    View Link
                  </span>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={copyLink}
                  disabled={!shareUrl}
                  className={`${itemClass} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {copyStatus === "copied"
                    ? "Link copied"
                    : copyStatus === "error"
                      ? "Copy failed"
                      : "Copy Link"}
                </button>
                <Link href={editHref} role="menuitem" className={itemClass} onClick={closeMenu}>
                  Edit Link
                </Link>
                <Link
                  href={`${detailHref}?tab=summary`}
                  role="menuitem"
                  className={itemClass}
                  onClick={closeMenu}
                >
                  View Analytics
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setReportOpen(true);
                    closeMenu();
                  }}
                  className={itemClass}
                >
                  Download Report
                </button>
                {canDeactivate ? (
                  <form action={disablePaymentLinkAction}>
                    <input type="hidden" name="id" value={linkId} />
                    <button type="submit" role="menuitem" className={itemClass}>
                      Deactivate Link
                    </button>
                  </form>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setConfirmingDelete(true)}
                  className={dangerClass}
                >
                  Delete Link
                </button>
              </>
            )}
          </div>
        </>
      ) : null}

      {reportOpen ? (
        <DownloadReportDialog
          linkId={linkId}
          linkTitle={title}
          customerFields={reportCustomerFields}
          onClose={() => setReportOpen(false)}
        />
      ) : null}
    </div>
  );
}
