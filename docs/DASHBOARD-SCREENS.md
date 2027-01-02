# Dashboard screens we have seen

Why: Anthony, 2026-12-01: "Please be taking note of the screens in case there
are changes so that next time you will be correct." Other companies change
their screens often. Read this before giving steps on one of them. If a
screen is not here, or looks different from what is written, ask him for a
screenshot, give the step from that, then update this file with the date.

Never: put a key, a secret or a client secret in this file.

## Google Cloud (console.cloud.google.com), seen 2026-12-01 on an iPad, Chrome

- The project name sits in a pill at the top ("StellaXafe Backup"); a small
  message says which organisation it is in ("stellaxafe-org").
- "OAuth consent screen" is now called **Google Auth Platform**. Its sidebar:
  Overview, Branding, Audience, Clients, Data Access, Verification Center,
  Settings.
- First time in, Overview offers a set up wizard, "Project configuration",
  with 4 steps: 1 App Information (App name, User support email, Next),
  2 Audience (Internal or External), 3 Contact Information (an email for
  Google's notices), 4 Finish (tick the policy box, Continue), then Create.
- After that, the old consent screen jobs are in the sidebar:
  Data Access = scopes (add `drive.file` and `email`), Audience = who may
  use it and Publish app (Testing ends the connection after 7 days, so
  publish to In production), Clients = Create client (Web application and
  its redirect addresses).
- Seen 2026-12-01 after Create: a toast "OAuth configuration created!" and
  Overview titled "OAuth Overview" with Metrics ("You haven't configured any
  OAuth clients for this project yet." and a **Create OAuth client**
  button) and Project Checkup. The sidebar is the same.
- Data Access, seen 2026-12-01: three tables, "Your non-sensitive scopes",
  "Your sensitive scopes" and "Your restricted scopes", each with API, Scope
  and User-facing description, and a bin icon to remove a row. After saving,
  a toast says "Data access changes saved!". `userinfo.email` and Google
  Drive API `drive.file` both sit under non-sensitive, so no Google review.
- Branding, seen 2026-12-01: App name; User support email (a drop down that
  lists ONLY the signed in Google account and Google Groups the person
  manages, so an address such as hello@stellaxafe.com cannot be chosen
  unless it is a Google Group); Logo file to upload (JPG, PNG or BMP, under
  1 MB, square, 120 x 120 best). **Warning printed on the screen: after a
  logo is uploaded the app must be submitted for Google verification, unless
  it is Internal or its status is Testing.** So no logo while we publish
  to production without verification. App domain: Application home page,
  privacy policy link, terms of service link. Authorized domains: a list
  with Add domain (each needs to be pre-registered here when used on the
  consent screen or in a client's configuration). Developer contact
  information: Email addresses (any address can be typed). Buttons: Save,
  Discard changes (Save stays grey until the required fields are valid).
- Branding saved, seen 2026-12-01: toast "Branding changes saved!"; the
  page has sections App information, App logo, App domain, Authorized
  domains, Developer contact information.
- Audience, seen 2026-12-01: "Publishing status" (shows **In production**
  with a **Back to testing** button; while in Testing there is a **Publish
  app** button that opens a confirmation box), "User type" (External, with
  **Make internal**), "OAuth user cap" (0 users / 100; it only limits apps
  asking for unapproved sensitive or restricted scopes, so it does not
  apply to drive.file and email). The confirmation box says an app needs
  verification if it has a logo or many domains; Anthony read it and had
  neither, so it published at once.
- Clients, seen 2026-12-01: a list "OAuth 2.0 Client IDs" (Name, Creation
  date, Type, Client ID with a copy icon, Actions pencil and bin) and the
  buttons Create client, Delete, Restore deleted OAuth clients. Opening a
  client shows "Client ID for Web application": Name, Authorized JavaScript
  origins (Add URI), Authorized redirect URIs (URIs 1, 2... each with a bin,
  Add URI), a tick box "Use this client for an AI-powered agent", Save and
  Cancel. Toast "OAuth client saved". Note printed: it may take 5 minutes to
  a few hours for settings to take effect. A banner says the domains of the
  URIs are added to the authorised domains automatically.
- The Drive API is switched on separately: APIs and Services, Library.

## Cloudflare

- **Add an address to a Pages project** (Cloudflare's guide, given to Anthony
  2027-01-02, and the address opened; no screenshot seen): Workers & Pages,
  the project, Custom domains, Set up a custom domain, type the address,
  Continue, Activate domain. The DNS record (the entry that points the address
  at the site) is added by itself.

- A new API token: the permissions list is not enough on its own. The
  account has to be added under the account resources (account policy) or
  the token cannot reach it (Anthony, 2026-11-26).

### New API token, seen 2026-12-28 on an iPad, Chrome

- Settings now opens as a floating window. Left side: **User settings**, then
  **API credentials**, then **API tokens**. **Account settings** is lower down.
- The form: **Token name**, then **Policies**. An account policy has
  **Include** and the account's name, then a search box with **Bulk Select**
  beside it, then the permissions as rows of tick boxes under headings
  (Developer Platform and so on). No template was seen on this screen.
- The **Workers** row has Metadata Read, Content Read, Edit and **Admin**.
  Edit only updates a Worker that already exists. Making a new Worker needs
  **Admin** (Cloudflare's guide, read 2026-12-28).
- Other rows seen: Containers, Workers Agents Configuration, Workers Builds
  Configuration, **Workers KV Storage**, Workers Observability, each with
  Read and Edit.
- An address on a domain needs **Workers Routes** (edit) and **DNS** (edit).
  They are not in the account policy: tap **Add new policy**, then **Add new
  Zone policy**, choose the domain, then search for each.
- Below: **Token expiration** (No expiration, 7 days, 30 days, 90 days, 1
  year, Custom), Client IP address filtering (leave empty), then **Continue to
  summary**. The summary lists every permission, so check it there.
- What worked for a new app: Workers Admin, Workers KV Storage Edit, Workers
  R2 Storage Edit, Account Settings Read, and for the domain Workers Routes
  Edit and DNS Edit. It put amaraMED Testing online the first time.

### Bot protection turns GitHub's computers away, 2026-12-29

- GitHub's check of an address on stellaxafe.com gets 403, on the demos and on
  amaraMED. People and browsers pass.
- Likely Bot Fight Mode, not confirmed: our key cannot read that setting.
  Cloudflare's guide says the free plan's Bot Fight Mode cannot be skipped by a
  rule. It is only on or off, for the whole domain.
- What fixed it on amaraMED: the job lets in its own computer's address with an
  IP Access rule while it checks, then deletes the rule. The key needs
  **Firewall Services** (edit), under App Security in the zone policy.
- Editing a token shows the same form and the same summary. The key itself
  stays the same, and no new key is shown.
- What went wrong: the steps were given from the guide, which spoke of an
  "Edit Cloudflare Workers" template and left out storage. Ask for the screen
  first.

### Turnstile, seen 2026-12-06 on an iPad, Safari

- Reached from the left icon menu (icons only, no words). The page is
  titled **Turnstile widgets**.
- Top right: two buttons, **Add widget manually** (white) and **Set up
  with Spin** (blue). Spin hands the setup to an AI coding agent; we use
  **Add widget manually**.
- With no widget yet, the page shows only a "Turnstile Spin" card.
- **Add widget manually** opens "Add Widget" (seen 2026-12-06): Widget name
  (a box); Hostname Management ("Search or enter a hostname", up to 10);
  Widget Mode (Managed, marked Recommended, Non-interactive, Invisible);
  "Skip future security rule challenges for verified visitors" (a switch,
  off); then Cancel and a blue **Create** at the bottom.
- With a widget made (seen 2026-12-06): a table with Widget Name (the site
  key under it), Number of hostnames, Likely human, Widget Mode,
  Pre-Clearance, and a "..." at the end of each row. The secret key is not
  in the table; it is found by opening the widget.
- The row's "..." menu (seen 2026-12-06): Set up siteverify with Spin,
  View analytics, **Edit Widget**, Delete (red). The secret key is
  expected under Edit Widget.

## Neon

- The connection string is on the project's dashboard, "Connect". Use the
  direct one (without `-pooler`) when a session has to last. The string is
  a secret: it goes into GitHub secrets only, never into a chat.

## Supabase (supabase.com/dashboard), seen 2026-12-06 on an iPad, Safari

- Top bar: organisation "Rhema Medical Center" (FREE), then the project
  (switch between Rhema-testing and live with the arrows next to the
  name), then the branch "main PRODUCTION".
- Left icon menu; the padlock icon is **Authentication**. Its own menu:
  MANAGE (Users, OAuth Apps), NOTIFICATIONS (Emails), CONFIGURATION
  (Policies, Sign In / Providers, Passkeys, OAuth Server, Sessions, Rate
  Limits, Multi-Factor, URL Configuration, **Attack Protection**, Auth
  Hooks, Audit Logs, Performance).
- **Attack Protection** (seen 2026-12-06): section "Bot and Abuse
  Protection" with a switch "Enable Captcha protection", then "Prevent use
  of leaked passwords" (DISABLED, "Configure in email provider"; accepted
  warning, leave it), then a green **Save changes**.
- With the switch on, two more rows appear: "Choose Captcha Provider" (a
  drop down that starts on hCaptcha; pick Turnstile) and "Captcha secret"
  (a box with Reveal). Then Cancel and Save changes.

### New project, seen 2026-12-28 on an iPad, Chrome (amaraMED account)

- The form, top to bottom: Organization, GitHub (optional, "Connect GitHub"),
  Project name, Database password (with Copy, and "Generate a password" under
  it), Region (opens on "Europe"), Data access.
- Data access has three ticks: "Enable Data API" (already on), "Grant API
  access to new tables automatically" and "Enable RLS on new tables
  automatically" (both off).
- For our apps: only the first is ticked. Our SQL gives each table its rights
  and RLS itself. The third makes a function, `rls_auto_enable`, which we had to
  close on Rhema (migration 20261028130000).
- Do not connect GitHub here: our own GitHub jobs apply the SQL.

### Generate token, seen 2026-12-28 on an iPad, Chrome

- Address: supabase.com/dashboard/account/tokens. "Generate token" is a panel in
  two steps, "Configure" then "Review access" (green button, bottom right).
- Name; Expires in (30 days); Resource access: Project (recommended) or
  Organization (all its projects), then a box to pick the organisation;
  Permissions: a drop down of presets, for example "Preset · Full access".
  "Create legacy token" is a link for a key to the whole account; not needed.
- amaraMED: Organization, amaraMED, Full access, 30 days, while we build. One key
  for testing and live.

## Meta Business (business.facebook.com), seen 2026-12-15 on an iPad, Chrome

- Settings, business portfolio "StellaXafe Technologies Limited". Left
  list: Accounts (Pages, Ad accounts, Business assets, Apps, Instagram,
  WhatsApp accounts, Messaging, Threads), then Data sources, Requests.
- WhatsApp accounts page: a search box "Search by phone number" and a blue
  "+ Add" button at the top right. "People with full access" lists Amara
  (a system user) and Anthony Nwobosi.
- "+ Add" opens "Choose an account setup option" with 3 choices:
  1. Create a new WhatsApp account (connect to the WhatsApp Business
     Platform, owned by this portfolio).
  2. Request a WhatsApp Business account for a client (a new account for
     another business).
  3. Link a WhatsApp Business account (one used by the WhatsApp Business
     app).

### Meta Business, WhatsApp account: "Choose the number you would like to use" (2026-12-15, his iPad screenshot)

A window with steps down the left: Details (ticked), Phone number, Phone
verification, Messaging account. On the right: "Use a display name only",
or "Add a new number" (Verification is required), a country box (NG +234)
and the number box, then "Choose how you would like to verify your number":
Text message or Phone call (for a landline). Back and Continue at the foot.
If the number is still on another WhatsApp account, a red box says "This
phone number is already in use by another WhatsApp account. Moving a phone
number between WhatsApp accounts isn't supported."

## Platform files moved to Drive (2026-12-18)

The master copy of the checked steps for each platform is now in his Drive,
folder "11 - Platform setup steps, checked from real screens" (one file per
platform). This file stays as the copy beside the code; update both in the
same turn.

### Meta, seen 2026-12-18 on an iPad (summary; the full steps are in Drive)

- WhatsApp accounts page (Business Settings): Summary, People, Partners and
  More tabs. The phone number ID is NOT on it.
- The phone number ID is on developers.facebook.com: My Apps, the app, Use
  cases, the WhatsApp card's Customize, Step 2 Production setup. Each account
  shows its Messaging Account ID and each number's Phone Number ID. The same
  page has "Subscribe webhooks" per account (Amara on, Rhema off: the
  webhook address is one per app, so do not switch Rhema's on yet).
- A system user for Rhema: Business Settings, Users, System users, Add
  (name, role Employee). Assign assets: the WhatsApp account (Messages on)
  AND the app (Test app on); without the app, Generate token says "No
  permissions available". Refresh the page after assigning. Generate token:
  app, expiry, permission `whatsapp_business_messaging`, then the token is
  shown once. It goes straight into GitHub secrets.
- GitHub: repository, Settings, Secrets and variables, Actions, New
  repository secret: Name, Secret, Add secret.
