# Microsoft Store automated publishing for Sliptab

## What is already done
- Product exists in Partner Center: Sliptab, Store ID `9NS37L3WSB5S`
- Submission 1 was created manually on Nov 26, 2026, including age ratings.
  The Store listing went live Nov 27, 2026. The Submission API can only
  work after this first manual submission, so this prerequisite is met.
- Workflow `.github/workflows/msstore.yml` builds the MSIX and, when the
  Run workflow `publish` input is ticked, publishes it automatically with
  the Microsoft Store CLI (`microsoft/microsoft-store-apppublisher@v1`).
- Identity, already in Partner Center and in `store/msstore-identity.json`:
  - Identity Name: `AdarshKumarSingh.Sliptab`
  - Publisher CN: `CN=E703DD0B-A477-4309-8A46-68B55E608AF5`
  - PublisherDisplayName: `Adarsh Kumar Singh`
  - Seller ID: `97345070`
  - Store URL: https://apps.microsoft.com/detail/9NS37L3WSB5S

## What the agent must still do, in order

### 1. Create the Microsoft Entra app (one time, manual, needs Adarsh)
This cannot be done by the API or by CI. It needs a human signed in to
Microsoft Entra / Partner Center with Global admin on the tenant.

1. Go to Partner Center, Account settings, Tenants. Note the tenant, or
   create a new Entra ID directory in Partner Center if there is none.
2. In Microsoft Entra admin center, App registrations, New registration,
   single tenant, name it e.g. `Sliptab Store Publisher`.
3. Certificates and secrets, New client secret, copy the Value at once,
   it is only shown once. Note the expiry, Entra secrets last at most
   24 months, set a reminder to rotate it.
4. In Partner Center, Account settings, User management, add this Entra
   application with the Manager role.
5. Copy these 3 values: Tenant ID, Client ID (Application ID), Client secret.

### 2. Add the 4 GitHub repository secrets
Repo: https://github.com/asinadarsh/sliptab
Settings, Secrets and variables, Actions, New repository secret:

| Secret name | Value |
| --- | --- |
| `AZURE_AD_TENANT_ID` | Tenant ID from step 1 |
| `AZURE_AD_APPLICATION_CLIENT_ID` | Client ID from step 1 |
| `AZURE_AD_APPLICATION_SECRET` | Client secret from step 1 |
| `SELLER_ID` | `97345070` |

Never commit these values. Never paste the client secret in chat, in a
file, or in a log.

### 3. Run the workflow
GitHub, Actions, msstore, Run workflow, tick
"Publish to the Microsoft Store", Run workflow.

It builds the MSIX from `desktop/src-tauri/tauri.conf.json` version
(currently 1.0.4, so the package is 1.0.4.0), then runs:
`msstore reconfigure --tenantId ... --sellerId ... --clientId ... --clientSecret ...`
`msstore publish Sliptab_1.0.4.0_x64.msix -id 9NS37L3WSB5S`

If the secrets are missing, the publish job fails with a clear message
and only the MSIX is built. A normal run with Publish unticked only
builds the MSIX, exactly as before.

### 4. Verify
- Partner Center, Sliptab, Application overview, status should go to
  "In certification", Submission 2, then "In the Store" after a few
  hours, up to 3 business days.
- Store page: https://apps.microsoft.com/detail/9NS37L3WSB5S
- Do not edit an API-created submission in Partner Center. If you do,
  the API can no longer change or commit that submission.

## API underneath, for reference
Microsoft Store Submission API, base https://manage.devcenter.microsoft.com
Token: `POST https://login.microsoftonline.com/<tenant_id>/oauth2/token`,
`grant_type=client_credentials`, `resource=https://manage.devcenter.microsoft.com`,
valid 60 minutes.
- `POST /v1.0/my/applications/9NS37L3WSB5S/submissions` create, clone of last published
- `PUT /v1.0/my/applications/9NS37L3WSB5S/submissions/{submissionId}` update
- `POST /v1.0/my/applications/9NS37L3WSB5S/submissions/{submissionId}/commit` submit
- `GET /v1.0/my/applications/9NS37L3WSB5S/submissions/{submissionId}/status` status
- `DELETE /v1.0/my/applications/9NS37L3WSB5S/submissions/{submissionId}` delete draft

The msstore CLI wraps these calls. Prefer the CLI, do not hand code the
REST calls unless the CLI cannot do a specific task.

## Other tasks the agent can do autonomously, once the Entra app exists
- Check certification status via the API / `msstore` CLI, no browser needed.
- Create a new submission from the last published one, upload a new MSIX,
  update listing text, screenshots, pricing, and commit it.
- Package flights for gradual rollouts, and in-app products, via the same API.
- It cannot create a new app, do a first submission, or change age ratings.
  Those stay manual in Partner Center.

Docs:
- https://learn.microsoft.com/en-us/windows/apps/publish/store-submission-api
- https://learn.microsoft.com/en-us/windows/apps/publish/msstore-dev-cli/github-actions
- https://learn.microsoft.com/en-us/windows/uwp/monetize/manage-app-submissions
