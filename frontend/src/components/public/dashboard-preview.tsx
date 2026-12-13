import Image from "next/image";
import { ShonaxLogo } from "@/components/brand/logo";
import {
  BarChartIcon,
  CheckIcon,
  ChevronDownIcon,
  DashboardIcon,
  LifeBuoyIcon,
  LinkIcon,
  ReceiptIcon,
  SlidersIcon,
  TrendingUpIcon,
  UsersIcon,
} from "@/components/ui/icons";

const sidebarItems = [
  { icon: DashboardIcon, label: "Dashboard", active: true },
  { icon: LinkIcon, label: "Payment Links", active: false },
  { icon: UsersIcon, label: "Customers", active: false },
  { icon: ReceiptIcon, label: "Transactions", active: false },
  { icon: BarChartIcon, label: "Analytics", active: false },
  { icon: SlidersIcon, label: "Account Settings", active: false },
  { icon: LifeBuoyIcon, label: "Help & Support", active: false },
];

const stats = [
  { icon: LinkIcon, label: "Total Links", value: "12" },
  { icon: TrendingUpIcon, label: "Total Revenue", value: "$3,420" },
  { icon: UsersIcon, label: "Customers", value: "248" },
  { icon: CheckIcon, label: "Success Rate", value: "98.5%" },
];

/**
 * Sample SHONAX dashboard illustration used in the hero, matching the
 * reference composition: dark sidebar, welcome header, four stat cards and a
 * revenue chart, with a floating growth card. Figures shown are sample
 * dashboard data inside the illustration, not company-wide claims.
 */
export function DashboardPreview() {
  return (
    <div
      role="img"
      aria-label="Sample preview of the SHONAX dashboard, showing payment link statistics and a revenue overview chart."
      className="relative mx-auto w-full max-w-xl"
    >
      <p className="sr-only">
        The SHONAX workspace brings payment links, customers, transactions and
        analytics together in one dashboard.
      </p>
      <span className="absolute -top-3 left-5 z-10 -rotate-2 rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-on-brand shadow-[0_10px_20px_-10px_rgba(244,119,53,0.9)] sm:left-7 sm:text-xs">
        Sample preview
      </span>

      <div
        aria-hidden="true"
        className="relative -rotate-2 rounded-[1.75rem] bg-night p-2 shadow-[0_45px_90px_-35px_rgba(11,44,36,0.55)] sm:rounded-[2rem] sm:p-2.5"
      >
        <div className="flex overflow-hidden rounded-[1.35rem] bg-white sm:rounded-[1.6rem]">
          {/* Sidebar */}
          <div className="flex w-12 shrink-0 flex-col bg-brand px-2 py-3.5 text-on-brand sm:w-[31%] sm:px-3.5 sm:py-5">
            <div className="hidden sm:block">
              <ShonaxLogo tone="light" size="sm" />
            </div>
            <span className="mx-auto flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white sm:hidden">
              <Image
                src="/brand/shonax-emblem.png"
                alt=""
                width={512}
                height={512}
                sizes="32px"
                className="h-full w-full object-contain"
                aria-hidden="true"
              />
            </span>

            <ul className="mt-5 space-y-1 sm:mt-6 sm:space-y-1.5">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.label}>
                    <span
                      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[10px] font-medium leading-tight sm:px-2.5 sm:py-2 sm:text-[11px] ${
                        item.active
                          ? "bg-accent text-on-brand shadow-sm"
                          : "text-on-brand/70"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                      <span className="hidden truncate sm:inline">
                        {item.label}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Main panel */}
          <div className="min-w-0 flex-1 p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-ink sm:text-base">
                  Welcome back!
                </p>
                <p className="mt-0.5 truncate text-[10px] text-ink/55 sm:text-[11px]">
                  Here&apos;s what&apos;s happening with your account.
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white py-1 pl-1 pr-2 text-[10px] font-medium text-ink shadow-sm sm:text-[11px]">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-soft text-[8px] font-bold text-brand-text">
                  JD
                </span>
                John Doe
                <ChevronDownIcon className="h-3 w-3 text-ink/50" />
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2 min-[420px]:grid-cols-4 sm:mt-5 sm:gap-2.5">
              {stats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-line/70 bg-white p-2.5 shadow-[0_6px_16px_-10px_rgba(16,61,50,0.25)] sm:p-3"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-brand-text sm:h-7 sm:w-7">
                      <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <p className="mt-2 text-[9px] font-medium leading-tight text-ink/55 sm:text-[10px]">
                      {stat.label}
                    </p>
                    <p className="mt-0.5 text-sm font-bold tracking-tight text-ink sm:text-base">
                      {stat.value}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="mt-3.5 rounded-xl border border-line/70 bg-white p-3 sm:mt-4 sm:p-3.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold text-ink sm:text-xs">
                  Revenue Overview
                </p>
                <span className="flex items-center gap-1 rounded-full bg-ivory px-2 py-1 text-[9px] font-medium text-ink/60 sm:text-[10px]">
                  Last 30 days
                  <ChevronDownIcon className="h-3 w-3" />
                </span>
              </div>

              <div className="mt-2.5 flex gap-2">
                <div className="flex flex-col justify-between py-0.5 text-right text-[8px] leading-none text-ink/45 sm:text-[9px]">
                  <span>$3k</span>
                  <span>$2k</span>
                  <span>$1k</span>
                  <span>$0</span>
                </div>
                <svg
                  viewBox="0 0 320 118"
                  className="h-20 w-full sm:h-24"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  focusable="false"
                >
                  {[24, 54, 84].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      x2="320"
                      y1={y}
                      y2={y}
                      stroke="#E9EEEB"
                      strokeWidth="1"
                    />
                  ))}
                  <path
                    d="M4 104 L34 96 L58 102 L84 84 L108 90 L134 72 L158 80 L184 60 L208 68 L232 48 L256 54 L282 34 L308 20 L316 16 L316 118 L4 118 Z"
                    fill="#103D32"
                    opacity="0.07"
                  />
                  <path
                    d="M4 104 L34 96 L58 102 L84 84 L108 90 L134 72 L158 80 L184 60 L208 68 L232 48 L256 54 L282 34 L308 20 L316 16"
                    fill="none"
                    stroke="#103D32"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {[
                    [84, 84],
                    [158, 80],
                    [232, 48],
                    [316, 16],
                  ].map(([cx, cy]) => (
                    <circle
                      key={`${cx}-${cy}`}
                      cx={cx}
                      cy={cy}
                      r="3.5"
                      fill="#103D32"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  ))}
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating growth card */}
      <div
        aria-hidden="true"
        className="absolute -bottom-5 right-2 flex -rotate-2 items-center gap-2.5 rounded-2xl bg-white px-3.5 py-3 shadow-[0_24px_45px_-18px_rgba(16,61,50,0.45)] ring-1 ring-line/60 sm:-right-3 sm:gap-3 sm:px-4"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand-text sm:h-10 sm:w-10">
          <TrendingUpIcon className="h-5 w-5" />
        </span>
        <span className="text-xs font-bold leading-snug text-ink sm:text-sm">
          Grow Your Business
          <br />
          with SHONAX
        </span>
      </div>
    </div>
  );
}
