import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-navy text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="col-span-1">
            {/* Same horizontal lockup as the header */}
            <Link
              href="/"
              className="inline-flex h-16 items-center"
              aria-label="TempChair home"
            >
              <Logo size="lg" fillHeight tone="dark" />
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-white/70">
              Connecting dental professionals with clinics that need them. Fast, reliable temp staffing for the dental industry.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-white">For Dental Professionals</h3>
            <ul className="mt-3 space-y-2">
              <li><Link href="/jobs" className="text-sm text-white/70 hover:text-gold">Browse Jobs</Link></li>
              <li><Link href="/sign-up" className="text-sm text-white/70 hover:text-gold">Create Profile</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-white">For Clinics</h3>
            <ul className="mt-3 space-y-2">
              <li><Link href="/workers" className="text-sm text-white/70 hover:text-gold">Find Dental Professionals</Link></li>
              <li><Link href="/clinics" className="text-sm text-white/70 hover:text-gold">Clinic Directory</Link></li>
              <li><Link href="/sign-up" className="text-sm text-white/70 hover:text-gold">Post a Position</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-white">Company</h3>
            <ul className="mt-3 space-y-2">
              <li><Link href="/pricing" className="text-sm text-white/70 hover:text-gold">Pricing</Link></li>
              <li><Link href="/contact" className="text-sm text-white/70 hover:text-gold">Contact</Link></li>
              <li><Link href="/terms" className="text-sm text-white/70 hover:text-gold">Terms of Service</Link></li>
              <li><Link href="/privacy" className="text-sm text-white/70 hover:text-gold">Privacy Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-white/10 pt-6">
          <p className="text-center text-xs text-white/55">
            &copy; {new Date().getFullYear()} TempChair. All rights reserved. Boise, Idaho.
          </p>
        </div>
      </div>
    </footer>
  );
}
