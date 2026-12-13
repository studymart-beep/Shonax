import { FacebookIcon, MessageCircleIcon, SendIcon } from "@/components/ui/icons";
import { ShareButton } from "@/components/ui/share-button";

/**
 * Share intents for a payment link. These only open the chosen app/site with
 * the link pre-filled — SHONAX does not record shares, so no share counts
 * are derived from them.
 */
export function ShareViaLinks({ url, title }: { url: string; title: string }) {
  const text = `${title} — Pay securely through SHONAX`;
  const channels = [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
      className: "bg-[#25D366] text-on-brand",
      icon: <MessageCircleIcon className="h-5 w-5" />,
    },
    {
      label: "Telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
      className: "bg-[#2AABEE] text-on-brand",
      icon: <SendIcon className="h-5 w-5" />,
    },
    {
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      className: "bg-[#1877F2] text-on-brand",
      icon: <FacebookIcon className="h-5 w-5" />,
    },
  ];

  return (
    <div>
      <p className="text-sm font-semibold text-ink">Share via</p>
      <div className="mt-3 flex flex-wrap items-start gap-5">
        {channels.map((channel) => (
          <a
            key={channel.label}
            href={channel.href}
            target="_blank"
            rel="noreferrer"
            className="flex flex-col items-center gap-1.5 text-[11px] font-medium text-ink/65 hover:text-brand-text"
          >
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-full ${channel.className}`}
            >
              {channel.icon}
            </span>
            {channel.label}
          </a>
        ))}

        <span className="flex flex-col items-center gap-1.5 text-[11px] font-medium text-ink/65">
          <ShareButton
            url={url}
            title={title}
            text="Pay securely through SHONAX:"
            label="More options"
            variant="secondary"
            iconOnly
            className="[&>button]:h-12 [&>button]:w-12 [&>button]:rounded-full"
          />
          More
        </span>
      </div>
    </div>
  );
}
