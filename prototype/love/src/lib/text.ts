/* Fills the {placeholder} templates that live in site.json (aria labels). Price templates use fillPrice. */
export function fill(text: string, vars: Record<string, string | number>) {
  return Object.entries(vars).reduce((out, [key, value]) => out.split(`{${key}}`).join(String(value)), text);
}
