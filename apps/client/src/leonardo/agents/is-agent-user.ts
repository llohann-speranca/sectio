/** Agent accounts use non-routable .invalid emails. */
export function isAgentEmail(email?: string | null): boolean {
  return !!email && email.endsWith("@agents.invalid");
}
