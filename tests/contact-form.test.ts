import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CONTACT_HONEYPOT_FIELD,
  CONTACT_LIMITS,
  CONTACT_SEND_FAILED,
  buildContactEmail,
  deliverContactMessage,
  honeypotTriggered,
  parseContactFormData,
  parseContactInput,
} from "@/lib/email/contact";
import { contactInboxAddress, emailReplyTo, outboundMarketingEmail } from "@/lib/email/core";

const root = path.resolve(__dirname, "..");

function validInput(overrides: Record<string, string> = {}) {
  return {
    name: "Jane Doe",
    email: "Jane.Doe@Example.com",
    subject: "Shift coverage",
    message: "Can you help with a Friday hygienist shift?",
    ...overrides,
  };
}

test("contact form requires name, email, subject, and message", () => {
  const empty = parseContactInput({});
  assert.equal(empty.ok, false);
  if (!empty.ok) {
    assert.equal(empty.fieldErrors.name, "Name is required.");
    assert.equal(empty.fieldErrors.email, "Enter a valid email address.");
    assert.equal(empty.fieldErrors.subject, "Subject is required.");
    assert.equal(empty.fieldErrors.message, "Message is required.");
  }
});

test("contact form rejects invalid email and over-long fields", () => {
  const invalidEmail = parseContactInput(validInput({ email: "not-an-email" }));
  assert.equal(invalidEmail.ok, false);
  if (!invalidEmail.ok) assert.equal(invalidEmail.fieldErrors.email, "Enter a valid email address.");

  const longName = parseContactInput(validInput({ name: "A".repeat(CONTACT_LIMITS.name + 1) }));
  assert.equal(longName.ok, false);
  if (!longName.ok) assert.match(longName.fieldErrors.name ?? "", /100 characters/);

  const longSubject = parseContactInput(validInput({ subject: "S".repeat(CONTACT_LIMITS.subject + 1) }));
  assert.equal(longSubject.ok, false);
  if (!longSubject.ok) assert.match(longSubject.fieldErrors.subject ?? "", /200 characters/);

  const longMessage = parseContactInput(validInput({ message: "M".repeat(CONTACT_LIMITS.message + 1) }));
  assert.equal(longMessage.ok, false);
  if (!longMessage.ok) assert.equal(longMessage.fieldErrors.message, "Message must be 8,000 characters or fewer.");
});

test("contact form normalizes fields and reads FormData", () => {
  const parsed = parseContactInput(
    validInput({
      name: "  Jane\nDoe  ",
      email: "  Jane.Doe@Example.com ",
      subject: "Hello\r\nthere",
      message: "Line 1\r\nLine 2",
    }),
  );
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(parsed.data, {
      name: "Jane Doe",
      email: "jane.doe@example.com",
      subject: "Hello there",
      message: "Line 1\nLine 2",
    });
  }

  const form = new FormData();
  form.set("name", "Jane Doe");
  form.set("email", "jane@example.com");
  form.set("subject", "Hello");
  form.set("message", "Need help");
  const fromForm = parseContactFormData(form);
  assert.equal(fromForm.ok, true);
});

test("contact email HTML is escaped and Reply-To is the submitter", () => {
  const previousContact = process.env.CONTACT_EMAIL;
  const previousFrom = process.env.EMAIL_MARKETING_FROM;
  delete process.env.CONTACT_EMAIL;
  delete process.env.EMAIL_MARKETING_FROM;
  try {
    const parsed = parseContactInput(
      validInput({
        name: "Jane <script>",
        email: "jane@example.com",
        subject: "Need <help>",
        message: "<img src=x onerror=alert(1)>\nThanks",
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    const payload = buildContactEmail(parsed.data);
    assert.equal(payload.to, "hello@tempchair.com");
    assert.equal(payload.from, "TempChair <noreply@notifications.tempchair.com>");
    assert.equal(payload.replyTo, "jane@example.com");
    assert.equal(payload.subject, "Contact form: Need <help>");
    assert.match(payload.html, /Jane &lt;script&gt;/);
    assert.match(payload.html, /Need &lt;help&gt;/);
    assert.match(payload.html, /&lt;img src=x onerror=alert\(1\)&gt;<br>Thanks/);
    assert.doesNotMatch(payload.html, /<script>/);
    assert.doesNotMatch(payload.html, /<img /);
    assert.match(payload.text, /<img src=x onerror=alert\(1\)>/);

    process.env.CONTACT_EMAIL = "support@tempchair.com";
    process.env.EMAIL_MARKETING_FROM = "TempChair News <news@news.tempchair.com>";
    const configured = buildContactEmail(parsed.data);
    assert.equal(configured.to, "support@tempchair.com");
    assert.equal(configured.from, "TempChair News <news@news.tempchair.com>");
    assert.equal(contactInboxAddress(), "support@tempchair.com");
  } finally {
    if (previousContact === undefined) delete process.env.CONTACT_EMAIL;
    else process.env.CONTACT_EMAIL = previousContact;
    if (previousFrom === undefined) delete process.env.EMAIL_MARKETING_FROM;
    else process.env.EMAIL_MARKETING_FROM = previousFrom;
  }
});

test("contact delivery reports sender failure instead of success", async () => {
  const parsed = parseContactInput(validInput());
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const sent: unknown[] = [];
  const ok = await deliverContactMessage(parsed.data, async (payload) => {
    sent.push(payload);
    return { ok: true };
  });
  assert.deepEqual(ok, { ok: true });
  assert.equal(sent.length, 1);
  assert.equal((sent[0] as { replyTo: string }).replyTo, "jane.doe@example.com");

  const failed = await deliverContactMessage(parsed.data, async () => ({
    ok: false,
    error: "provider down",
  }));
  assert.deepEqual(failed, { ok: false, error: "provider down" });

  const threw = await deliverContactMessage(parsed.data, async () => {
    throw new Error("network");
  });
  assert.deepEqual(threw, { ok: false, error: CONTACT_SEND_FAILED });
});

test("honeypot field trips when filled", () => {
  assert.equal(CONTACT_HONEYPOT_FIELD, "company");
  assert.equal(honeypotTriggered(""), false);
  assert.equal(honeypotTriggered("   "), false);
  assert.equal(honeypotTriggered("Acme Dental"), true);
  assert.equal(honeypotTriggered(null), false);
});

test("outbound marketing mail defaults Reply-To to hello@ and honors EMAIL_REPLY_TO", () => {
  const previousReply = process.env.EMAIL_REPLY_TO;
  const previousFrom = process.env.EMAIL_MARKETING_FROM;
  delete process.env.EMAIL_REPLY_TO;
  delete process.env.EMAIL_MARKETING_FROM;
  try {
    assert.equal(emailReplyTo(), "hello@tempchair.com");
    const payload = outboundMarketingEmail({
      to: "worker@example.com",
      subject: "Friday shift",
      html: "<p>Hi</p>",
      text: "Hi",
      headers: { "List-Unsubscribe": "<https://www.tempchair.com/unsubscribe>" },
    });
    assert.equal(payload.replyTo, "hello@tempchair.com");
    assert.equal(payload.to, "worker@example.com");
    assert.equal(payload.from, "TempChair <noreply@notifications.tempchair.com>");

    process.env.EMAIL_REPLY_TO = "replies@tempchair.com";
    assert.equal(emailReplyTo(), "replies@tempchair.com");
    assert.equal(
      outboundMarketingEmail({
        to: "worker@example.com",
        subject: "Friday shift",
        html: "<p>Hi</p>",
        text: "Hi",
      }).replyTo,
      "replies@tempchair.com",
    );
  } finally {
    if (previousReply === undefined) delete process.env.EMAIL_REPLY_TO;
    else process.env.EMAIL_REPLY_TO = previousReply;
    if (previousFrom === undefined) delete process.env.EMAIL_MARKETING_FROM;
    else process.env.EMAIL_MARKETING_FROM = previousFrom;
  }
});

test("public pages and job-match delivery no longer use info@ and pass Reply-To", () => {
  const files = [
    "src/app/contact/page.tsx",
    "src/app/privacy/page.tsx",
    "src/app/terms/page.tsx",
    "data/scrape-queue.json",
    "src/lib/email/deliver.ts",
    "src/lib/email/contact-actions.ts",
  ];
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    assert.doesNotMatch(source, /info@tempchair\.com/);
  }
  const contactPage = fs.readFileSync(path.join(root, "src/app/contact/page.tsx"), "utf8");
  assert.match(contactPage, /hello@tempchair\.com/);
  assert.doesNotMatch(contactPage, /setTimeout/);
  assert.match(contactPage, /submitContactForm/);

  const deliver = fs.readFileSync(path.join(root, "src/lib/email/deliver.ts"), "utf8");
  assert.match(deliver, /outboundMarketingEmail/);

  const actions = fs.readFileSync(path.join(root, "src/lib/email/contact-actions.ts"), "utf8");
  assert.match(actions, /replyTo: payload\.replyTo/);
  assert.match(actions, /RULES\.contactIp/);
  assert.match(actions, /verifyTurnstileFromForm/);
});
