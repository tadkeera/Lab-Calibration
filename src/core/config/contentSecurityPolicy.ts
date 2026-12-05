/**
 * Content Security Policy of the production build (master prompt, section 30).
 *
 * The policy is written into the built `index.html` by the build (see
 * `vite.config.ts`); the development server keeps its inline module scripts, so the
 * policy is not applied there. A static host such as GitHub Pages cannot send
 * response headers, which is why the policy travels with the document.
 *
 * What the policy allows and why:
 *
 * - `script-src 'self'` — only the application bundles run. The build emits no inline
 *   script, so no `'unsafe-inline'`, no hash and no nonce is needed.
 * - `style-src 'self' 'unsafe-inline'` — the component library creates `<style>`
 *   elements at runtime and writes style attributes during animations. Inline styles
 *   cannot execute script, so this does not weaken the script restriction.
 * - `img-src`, `font-src`, `connect-src` — `data:` and `blob:` are needed by the QR
 *   code, the PDF preview and the page rasteriser used for PDF export. No remote
 *   origin is allowed anywhere.
 * - `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` — no plugin content,
 *   no base-tag redirection and no form submission to another origin.
 *
 * What a policy in a `<meta>` element cannot do: `frame-ancestors`, `X-Frame-Options`
 * and HSTS are only honoured in response headers. They are listed in `docs/security.md`
 * as the headers a server should add when the application is hosted by the laboratory.
 *
 * `'self'` is the origin (scheme, host, port), not the folder of the application. On a
 * shared host such as `github.io` every site of the same account shares that origin.
 */
export const CONTENT_SECURITY_POLICY_DIRECTIVES: readonly string[] = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "frame-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "form-action 'self'",
];

/** The policy as it is written into the `content` attribute of the meta element. */
export const CONTENT_SECURITY_POLICY = CONTENT_SECURITY_POLICY_DIRECTIVES.join('; ');
