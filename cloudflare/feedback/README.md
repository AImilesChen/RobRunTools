# Feedback and private reports

Players use the Feedback control on public pages. The admin inbox is at `/admin/`, with reports at `/admin/?view=analytics`. Both use the same server-side authentication check. A plain Astro preview serves the frontend only. Use Pages Functions to test submissions.

## Cloudflare Pages setup

1. Create a dedicated D1 database and run `schema.sql` against it. Bind it as `FEEDBACK_DB` to the Pages project. Use separate storage and credentials for preview and production.
2. In Cloudflare Zero Trust enable One-time PIN. Add a self-hosted Access application covering both `robrun.win/admin` and `robrun.win/admin/*`. Set an Allow policy for the single operator email and enable One-time PIN. Verify both URLs redirect an unauthenticated visitor into Access. Keep the public form and `/api/feedback` outside Access.
3. Set Pages variables `FEEDBACK_ACCESS_ISSUER` (full HTTPS team origin without trailing slash), `FEEDBACK_ACCESS_AUD` (application audience) and `FEEDBACK_ADMIN_EMAIL` (the same approved address). Set an independently generated random secret `FEEDBACK_RATE_SECRET`. The application validates the signed token on every admin request, including for alternative hostnames.
4. Redeploy after changing bindings. Test a message from a public page, successful email login, an unrelated identity, the handled status after a reload, and logout.

## Google read-only reports

Enable Google Analytics Data API and Search Console API for a service account. Grant the service account the Viewer role on the site's GA4 property and restricted user access on the site's Search Console property. Store its email in `GOOGLE_REPORT_CLIENT_EMAIL` and its PEM private key as the Pages secret `GOOGLE_REPORT_PRIVATE_KEY`. Set `GA4_PROPERTY_ID` to the numeric property ID. Set `GSC_SITE_URL` to the exact verified property, e.g. `sc-domain:robrun.win` or `https://robrun.win/`. Keep the key out of public build variables, source control and chat.

Verify that the published Tag Manager container sends page views and engagement to this property. The report reads existing data and respects the site's collection settings. GA4 periods end yesterday in the property's timezone. Search Console uses final web results ending three days ago, Pacific time. Compare a date and country against GA4 and a date and page against Search Console after setup. Configure authentication separately from reporting access. Revoking reporting access leaves the feedback inbox available.
