export type ClientSession = {
  signedIn: boolean;
  role: "worker" | "clinic" | "admin" | null;
  profileId: string | null;
  isAdmin: boolean;
  name: string | null;
  initials: string | null;
};
