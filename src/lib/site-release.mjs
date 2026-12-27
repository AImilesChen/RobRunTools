export const siteUrl = 'https://robrun.win';
export const ahrefsSiteVerification = '63164ef3f9f94610492766be158c149280e5693f3058a6234baf0907a06032dd';
export const bingSiteVerification = '5B3F27784F92AB167C79A47A4BC185D0';
export const adsensePublisherId = 'ca-pub-4721236545573117';
export const contactEmail = 'contact@robrun.win';
// This inbox received the Cloudflare Email Routing verification message.
export const publicContact = process.env.ROBRUN_CONTACT_VERIFIED === 'false' ? null : contactEmail;

export function canonicalUrl(pathname) {
  const path = '/' + pathname.replace(/^\/+|\/+$/g, '');
  return new URL(path === '/' ? path : path + '/', siteUrl).href;
}
