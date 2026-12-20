export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SPECIALTIES = ["Hygienist", "Assistant", "Dentist"] as const;
export type Specialty = (typeof SPECIALTIES)[number];

export function textField(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export type SignUpProfileData =
  | {
      role: "worker";
      firstName: string;
      lastName: string;
      specialty: Specialty;
      name: string;
      initials: string;
      jobAlertsOptIn: boolean;
      marketingOptIn: boolean;
    }
  | {
      role: "clinic";
      clinicName: string;
      contactName: string;
      name: string;
      initials: string;
      marketingOptIn: boolean;
    };

function formChecked(formData: FormData, name: string): boolean {
  const value = formData.get(name);
  return value === "on" || value === "true" || value === "1";
}

export type SignUpValidation =
  | { ok: true; email: string; password: string; profile: SignUpProfileData }
  | { ok: false; fieldErrors: Record<string, string> };

/**
 * Same rules as the frontend placeholder (required names per role, email format,
 * password at least 8) plus length caps and a specialty check.
 */
export function validateSignUp(formData: FormData): SignUpValidation {
  const role = textField(formData, "role");
  const email = textField(formData, "email").toLowerCase();
  const passwordRaw = formData.get("password");
  const password = typeof passwordRaw === "string" ? passwordRaw : "";
  const fieldErrors: Record<string, string> = {};
  let profile: SignUpProfileData | null = null;

  if (role === "worker") {
    const firstName = textField(formData, "firstName");
    const lastName = textField(formData, "lastName");
    const specialty = textField(formData, "specialty") || "Hygienist";
    if (!firstName) fieldErrors.firstName = "First name is required.";
    else if (firstName.length > 100) fieldErrors.firstName = "First name must be 100 characters or fewer.";
    if (!lastName) fieldErrors.lastName = "Last name is required.";
    else if (lastName.length > 100) fieldErrors.lastName = "Last name must be 100 characters or fewer.";
    if (!(SPECIALTIES as readonly string[]).includes(specialty)) fieldErrors.specialty = "Choose a specialty.";
    profile = {
      role: "worker",
      firstName,
      lastName,
      specialty: specialty as Specialty,
      name: firstName + " " + lastName,
      initials: ((firstName[0] ?? "") + (lastName[0] ?? "")).toUpperCase(),
      jobAlertsOptIn: formChecked(formData, "jobAlertsOptIn"),
      marketingOptIn: formChecked(formData, "marketingOptIn"),
    };
  } else if (role === "clinic") {
    const clinicName = textField(formData, "clinicName");
    const contactName = textField(formData, "contactName");
    if (!clinicName) fieldErrors.clinicName = "Clinic name is required.";
    else if (clinicName.length > 200) fieldErrors.clinicName = "Clinic name must be 200 characters or fewer.";
    if (!contactName) fieldErrors.contactName = "Contact name is required.";
    else if (contactName.length > 200) fieldErrors.contactName = "Contact name must be 200 characters or fewer.";
    profile = {
      role: "clinic",
      clinicName,
      contactName,
      name: clinicName,
      initials:
        clinicName
          .split(" ")
          .map((w) => w[0] ?? "")
          .join("")
          .slice(0, 2)
          .toUpperCase() || "??",
      marketingOptIn: formChecked(formData, "marketingOptIn"),
    };
  } else {
    fieldErrors.role = "Choose an account type.";
  }

  if (!email || !EMAIL_RE.test(email)) fieldErrors.email = "Enter a valid email address.";
  else if (email.length > 254) fieldErrors.email = "Email must be 254 characters or fewer.";
  if (password.length < 8) fieldErrors.password = "Use at least 8 characters.";
  else if (password.length > 128) fieldErrors.password = "Password must be 128 characters or fewer.";

  if (!profile || Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return { ok: true, email, password, profile };
}
