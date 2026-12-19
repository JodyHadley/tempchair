"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Mail, MapPin, Clock } from "lucide-react";
import { TurnstileField } from "@/components/auth/turnstile-field";
import { submitContactForm } from "@/lib/email/contact-actions";

const CONTACT_HONEYPOT_FIELD = "company";
const CONTACT_LIMITS = { name: 100, email: 254, subject: 200, message: 8000 } as const;

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [turnstileReset, setTurnstileReset] = useState(0);

  async function handleSubmit(formData: FormData) {
    setSending(true);
    setError("");
    setFieldErrors({});
    try {
      const result = await submitContactForm(formData);
      if (result.ok) {
        setSent(true);
        return;
      }
      setError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
      if (result.code === "captcha_failed") setTurnstileReset((key) => key + 1);
    } catch {
      setError("Could not send your message. Please try again or email us directly.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <div className="border-b border-border bg-neutral">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-4xl font-medium tracking-[-0.035em]">Contact Us</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Have a question, feedback, or need help? We&apos;d love to hear from you.
        </p>
      </div>
      </div>
      </div>
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Contact Info */}
        <div className="space-y-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 shrink-0">
              <Mail className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Email</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                <a href="mailto:hello@tempchair.com" className="text-primary hover:underline">
                  hello@tempchair.com
                </a>
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                We typically respond within 24 hours.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 shrink-0">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Location</h3>
              <p className="mt-1 text-sm text-muted-foreground">Boise, Idaho</p>
              <p className="text-xs text-muted-foreground mt-1">
                Serving the Treasure Valley and expanding.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 shrink-0">
              <Clock className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Hours</h3>
              <p className="mt-1 text-sm text-muted-foreground">Monday – Friday, 8am – 5pm MT</p>
              <p className="text-xs text-muted-foreground mt-1">
                The platform is available 24/7.
              </p>
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-2">
          {sent ? (
            <Card>
              <CardContent className="p-8 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
                <h2 className="mt-4 text-xl font-bold">Message Sent!</h2>
                <p className="mt-2 text-muted-foreground">
                  Thank you for reaching out. We&apos;ll get back to you within 24 hours.
                </p>
                <Button className="mt-6" onClick={() => { setSent(false); setName(""); setEmail(""); setSubject(""); setMessage(""); setError(""); setFieldErrors({}); }}>
                  Send Another Message
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Send Us a Message</CardTitle>
                <CardDescription>
                  Fill out the form below and we&apos;ll get back to you as soon as possible.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={handleSubmit} className="relative space-y-4">
                  <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
                    <Label htmlFor={CONTACT_HONEYPOT_FIELD}>Company</Label>
                    <Input
                      id={CONTACT_HONEYPOT_FIELD}
                      name={CONTACT_HONEYPOT_FIELD}
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="name">Name</Label>
                      <Input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required maxLength={CONTACT_LIMITS.name} aria-invalid={Boolean(fieldErrors.name)} />
                      {fieldErrors.name ? <p className="text-sm text-destructive">{fieldErrors.name}</p> : null}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input id="email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required maxLength={CONTACT_LIMITS.email} aria-invalid={Boolean(fieldErrors.email)} />
                      {fieldErrors.email ? <p className="text-sm text-destructive">{fieldErrors.email}</p> : null}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="subject">Subject</Label>
                    <Input id="subject" name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What is this about?" required maxLength={CONTACT_LIMITS.subject} aria-invalid={Boolean(fieldErrors.subject)} />
                    {fieldErrors.subject ? <p className="text-sm text-destructive">{fieldErrors.subject}</p> : null}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="message">Message</Label>
                    <Textarea id="message" name="message" value={message} onChange={(e) => setMessage(e.target.value)} rows={5} placeholder="How can we help?" required maxLength={CONTACT_LIMITS.message} aria-invalid={Boolean(fieldErrors.message)} />
                    {fieldErrors.message ? <p className="text-sm text-destructive">{fieldErrors.message}</p> : null}
                  </div>
                  {error ? (
                    <p role="alert" className="text-sm text-destructive">
                      {error}
                    </p>
                  ) : null}
                  <TurnstileField resetKey={turnstileReset} />
                  <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={sending}>
                    {sending ? "Sending..." : "Send Message"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
    </div>
  );
}
