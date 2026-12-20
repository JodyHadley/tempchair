import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { createMetadata } from "@/lib/seo";
import { HeroPreview } from "@/components/home/hero-preview";
import {
  Search,
  CalendarCheck,
  Star,
  ShieldCheck,
  Users,
  Building2,
  ArrowRight,
  CheckCircle2,
  MapPin,
} from "lucide-react";

export const metadata: Metadata = createMetadata({
  title: "TempChair — Dental Temp Staffing in Boise & Treasure Valley",
  description:
    "Fill dental shifts fast or find temp work in Boise. Connect clinics with hygienists, assistants, and dentists — no agency markup. Free for professionals.",
  path: "/",
});

export default function Home() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-[linear-gradient(135deg,#0D1C26_0%,#0E1A24_55%,#101824_100%)]">
        <div
          className="pointer-events-none absolute inset-0 opacity-100"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px)",
            backgroundSize: "72px 72px",
            maskImage:
              "radial-gradient(ellipse at 70% 50%, #000 20%, transparent 75%)",
          }}
        />
        <div className="pointer-events-none absolute -right-16 -top-16 h-[420px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(200,149,37,.16),transparent)]" />
        <div className="pointer-events-none absolute bottom-[-180px] right-[18%] h-[380px] w-[480px] rounded-full bg-[radial-gradient(closest-side,rgba(0,100,105,.30),transparent)]" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] xl:gap-10 xl:px-8 xl:py-24">
          <div className="max-w-xl">
            <div className="mb-6 inline-flex items-center gap-2.5 rounded-md border border-gold/45 bg-gold/10 px-3.5 py-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#E3C27A]">
              <span className="h-1.5 w-1.5 rounded-full bg-gold" />
              Now serving Boise, Idaho
            </div>
            <h1 className="text-4xl font-medium leading-[1.05] tracking-[-0.038em] text-white sm:text-5xl lg:text-6xl">
              Dental Staffing,{" "}
              <span className="font-accent text-gold">Simplified</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-[#D7D7D7] sm:text-xl">
              Connect with qualified dental hygienists, assistants, and dentists
              for temporary positions. Fill shifts fast, find great work — all in
              one trusted platform.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/sign-up?role=worker"
                className={cn(
                  buttonVariants({ variant: "gold", size: "lg" }),
                  "w-full sm:w-auto",
                )}
              >
                I&apos;m looking for work
                <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
              <Link
                href="/sign-up?role=clinic"
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" }),
                  "w-full border-white/40 bg-white/[0.03] text-white hover:bg-white/10 hover:text-white sm:w-auto",
                )}
              >
                I need staff
              </Link>
            </div>
            <div className="mt-8 flex flex-col gap-3 text-sm font-medium text-[#C9CED3] sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-gold" />
                Free for professionals
              </span>
              <span className="hidden h-1.5 w-1.5 rounded-full bg-gold sm:block" />
              <span className="inline-flex items-center gap-2">
                <MapPin className="h-4 w-4 text-gold" />
                Treasure Valley focus
              </span>
              <Link
                href="/#how-it-works"
                className="text-sm font-medium text-white/70 underline-offset-4 hover:text-white hover:underline"
              >
                See how it works
              </Link>
            </div>
          </div>

          <HeroPreview />
        </div>
      </section>

      {/* Trust bar — honest local proof */}
      <section className="border-y border-border bg-neutral">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-6 text-center md:grid-cols-4">
            {[
              { value: "Boise", label: "Treasure Valley focus" },
              { value: "100+", label: "Clinics pre-listed" },
              { value: "Free", label: "For professionals" },
              { value: "$0", label: "Agency markup" },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="text-2xl font-medium tracking-[-0.03em] text-navy sm:text-3xl">{stat.value}</p>
                <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Two audiences */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2">
          <Card className="relative overflow-hidden transition-colors hover:border-primary/40">
            <CardContent className="p-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-md bg-primary/10">
                <Users className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-2xl font-medium tracking-[-0.03em]">For Dental Professionals</h2>
              <p className="mt-3 text-muted-foreground">
                Create your profile, set your availability, and browse open
                shifts at clinics near you. Take control of your schedule and
                earn on your terms.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Browse open positions and shifts",
                  "Set your own availability",
                  "Build your reputation with ratings",
                  "Get matched with top clinics",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/sign-up?role=worker"
                className={cn(buttonVariants(), "mt-8 w-full")}
              >
                Join as a Professional
              </Link>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden transition-colors hover:border-primary/40">
            <CardContent className="p-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-md bg-primary/10">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-2xl font-medium tracking-[-0.03em]">For Dental Clinics</h2>
              <p className="mt-3 text-muted-foreground">
                Post your staffing needs and get matched with qualified,
                vetted dental professionals. Fill shifts in hours, not weeks.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Post positions with specific requirements",
                  "Browse qualified professional profiles",
                  "Review ratings and work history",
                  "AI-powered matching (coming soon)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/sign-up?role=clinic"
                className={cn(buttonVariants({ variant: "gold" }), "mt-8 w-full")}
              >
                Join as a Clinic
              </Link>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 bg-neutral">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-3xl font-medium tracking-[-0.035em] sm:text-4xl">
              How It{" "}
              <span className="font-accent text-navy">Works</span>
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Get started in minutes — whether you&apos;re hiring or looking for work.
            </p>
          </div>

          <div className="mt-12 overflow-hidden rounded-lg border border-border bg-white">
            <div className="grid items-stretch lg:grid-cols-[minmax(0,340px)_1fr]">
              <div className="flex items-center justify-center border-b border-border bg-neutral p-6 lg:border-b-0 lg:border-r">
                <Image
                  src="/images/illustrations/onboarding-steps.png"
                  alt=""
                  width={1152}
                  height={864}
                  className="h-auto w-full max-w-[320px] object-contain"
                />
              </div>
              <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
                {[
                  {
                    step: "1",
                    title: "Create Your Profile",
                    description:
                      "Sign up, tell us who you are — a clinic looking for staff or a professional looking for shifts. It takes less than 5 minutes.",
                  },
                  {
                    step: "2",
                    title: "Post or Browse",
                    description:
                      "Clinics post their staffing needs with dates and requirements. Professionals browse open shifts and apply to the ones that fit.",
                  },
                  {
                    step: "3",
                    title: "Work & Review",
                    description:
                      "Complete the assignment, then rate each other. Build your reputation and find the best matches over time.",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="flex items-start gap-3 rounded-md border border-border bg-white p-4"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-navy text-sm font-semibold text-white">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="text-base font-medium tracking-[-0.02em]">{item.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why choose us */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-3xl font-medium tracking-[-0.035em] sm:text-4xl">
            Why TempChair?
          </h2>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: "Trusted Ratings",
              description:
                "Two-way rating system means both clinics and dental professionals build verified reputations you can count on.",
            },
            {
              icon: CalendarCheck,
              title: "Flexible Scheduling",
              description:
                "Post a single shift or a full week. Dental professionals set their own availability — find the perfect fit every time.",
            },
            {
              icon: Search,
              title: "Smart Matching",
              description:
                "Our platform helps surface the best candidates for your specific needs based on skills, availability, and ratings.",
            },
            {
              icon: Users,
              title: "All Dental Roles",
              description:
                "Hygienists, dental assistants, and dentists — find or become a temp for any dental position.",
            },
            {
              icon: Building2,
              title: "Local First",
              description:
                "Built for Boise and expanding. We focus on quality connections in your local market.",
            },
            {
              icon: Star,
              title: "Professional Community",
              description:
                "Join a network of dental professionals who value quality work and reliable partnerships.",
            },
          ].map((feature) => (
            <Card key={feature.title} className="transition-shadow hover:shadow-md">
              <CardContent className="p-6">
                <feature.icon className="h-8 w-8 text-primary" />
                <h3 className="mt-4 font-medium tracking-[-0.02em]">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-navy">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-medium tracking-[-0.035em] text-white sm:text-4xl">
              Ready to Get{" "}
              <span className="font-accent text-gold">Started?</span>
            </h2>
            <p className="mt-4 text-lg text-white/75">
              Built for Boise-area clinics and dental professionals — claim a
              clinic, post a shift, or find your next temp day.
            </p>
            <div className="mt-8 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
              <Link
                href="/sign-up?role=worker"
                className={cn(buttonVariants({ size: "lg", variant: "gold" }), "w-full sm:w-auto")}
              >
                Join as a professional
              </Link>
              <Link
                href="/sign-up?role=clinic"
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" }),
                  "w-full border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto",
                )}
              >
                Join as a clinic
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
