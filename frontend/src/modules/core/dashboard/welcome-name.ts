/** The name the welcome greets: the employee's first name, else the email's local part, else Admin. */
export function welcomeFirstName(fullName?: string | null, email?: string | null): string {
  const first = fullName?.trim().split(/\s+/u)[0];
  if (first) return first;
  const local = email?.split("@")[0];
  if (local) return local.charAt(0).toUpperCase() + local.slice(1);
  return "Admin";
}
