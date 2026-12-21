import {
  Bell,
  CalendarDays,
  CreditCard,
  MapPin,
  ShieldCheck,
  UserRound,
} from "lucide-react";

export function HeroPreview() {
  return (
    <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
      <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50 xl:mb-4 xl:text-right">
        Product preview
      </p>

      <div className="relative flex flex-col gap-4 xl:block xl:h-[600px]">
        <article className="rounded-lg border border-border bg-white p-5 shadow-[0_24px_50px_rgba(0,0,0,0.32)] xl:absolute xl:right-0 xl:top-0 xl:z-20 xl:w-[320px]">
          <div className="flex items-center gap-3">
            <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-border bg-neutral text-sm font-semibold text-navy">
              RDH
              <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-primary">
                <ShieldCheck className="h-3 w-3 text-white" />
              </span>
            </div>
            <div>
              <p className="text-base font-semibold tracking-[-0.02em] text-navy">
                Hygienist profile
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                License on file · <span className="font-semibold text-primary">Verified</span>
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-sm text-muted-foreground">
            <UserRound className="h-4 w-4 shrink-0 text-primary" />
            <span className="whitespace-nowrap">Registered Dental Hygienist · Boise, ID</span>
          </div>
        </article>

        <article className="rounded-lg border border-border bg-white p-5 shadow-[0_30px_60px_rgba(0,0,0,0.38)] xl:absolute xl:left-0 xl:top-[168px] xl:z-30 xl:w-[360px] xl:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center rounded-md border border-[#EEDDB6] bg-[#FDF5E2] px-2.5 py-1 text-xs font-semibold text-[#9A7016]">
              Open shift
            </span>
            <span className="text-sm font-medium text-muted-foreground">Temp day</span>
          </div>
          <h2 className="mt-4 text-xl font-semibold tracking-[-0.025em] text-navy">
            Registered Dental Hygienist
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            <li className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E6E6E6] bg-neutral">
                <MapPin className="h-4 w-4" />
              </span>
              Boise, ID
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E6E6E6] bg-neutral">
                <CalendarDays className="h-4 w-4" />
              </span>
              Weekday shift · listed hours
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E6E6E6] bg-neutral">
                <CreditCard className="h-4 w-4" />
              </span>
              Rate shown on the posting
            </li>
          </ul>
          <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
            <span className="inline-flex h-10 items-center rounded-md border border-[#00555A] bg-primary px-4 text-sm font-semibold text-white">
              Apply Now
            </span>
            <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <i className="block h-2 w-2 rounded-full bg-gold" />
              Open
            </span>
          </div>
        </article>

        <article className="rounded-lg border border-border bg-white p-5 shadow-[0_20px_44px_rgba(0,0,0,0.3)] xl:absolute xl:bottom-0 xl:right-0 xl:z-40 xl:w-[320px]">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#9A7016]">
            <span className="h-2.5 w-2.5 rounded-full bg-gold shadow-[0_0_0_4px_rgba(200,149,37,0.18)]" />
            Job-match alerts
          </p>
          <p className="mt-2.5 text-balance text-base font-semibold leading-snug tracking-[-0.02em] text-navy">
            Open hygienist shifts near Boise
          </p>
          <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span className="text-pretty">
              Optional email alerts when you opt{"\u00A0"}in
            </span>
          </p>
        </article>
      </div>
    </div>
  );
}
