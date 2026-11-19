export const REPO_URL = 'https://github.com/Magerko/copilot'

// GitHub rejects very long URLs; I keep the prefilled body well under the ~8 KB that browsers and GitHub accept.
const MAX_BODY = 6000

/** A prefilled «new issue» page; the user still reviews and submits it on GitHub. */
export function newIssueUrl(title: string, body: string): string {
  const b = body.length > MAX_BODY ? `${body.slice(0, MAX_BODY)}\n…` : body
  return `${REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(b)}`
}
