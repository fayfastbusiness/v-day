# Jollies Bakery Monitor: Google Apps Script setup

A live dashboard over the "Our Bakeshop!" Google Sheets. It reads the sheets every time someone
opens the link (or presses **Reload now**), using **your** Google access. Staff only need
the link: no claude.ai account and no access to the sheet files. It never changes the sheets.

## Set it up (about 10 minutes, once)

1. Go to <https://script.google.com> signed in with the Google account that can open all three
   sheets ([Jollies] Operations, Marketing and Finance), then click **New project**.
2. Rename the project (top left) to `Jollies Bakery Monitor`.
3. **Code.gs**: select everything in the editor, delete it, and paste the contents of `Code.gs`.
4. **Index.html**: click **+** next to *Files* → **HTML**, name it exactly `Index` (the editor adds
   `.html`), delete what is there, and paste the contents of `Index.html`.
5. **Switch on fast loading**: in the left sidebar, click **+** next to **Services**, choose
   **Google Sheets API**, keep the identifier `Sheets`, and click **Add**. (Without it the dashboard
   still works, but loads much more slowly and shows "basic mode".)
6. Click **Save** (the disk icon).
7. Click **Deploy → New deployment**. Click the gear next to *Select type* → **Web app**.
   - Description: `Jollies dashboard`
   - **Execute as: Me**
   - **Who has access**: choose one
     - **Anyone**: opens with no sign-in at all (anyone with the link can see it, Finance included).
     - **Anyone with Google account**: staff sign in with any Google account first.
8. Click **Deploy**. Google asks you to authorise: **Authorize access** → choose your account →
   if you see "Google hasn't verified this app", click **Advanced → Go to Jollies Bakery Monitor (unsafe)**
   (it is your own script) → **Allow**. It only asks for permission to read your spreadsheets.
9. Copy the **Web app URL** (ends in `/exec`). That is the link to send to staff.

## Optional settings (top of Code.gs)

- `PASSCODE: ''`: put a word between the quotes (for example `'jollies2026'`) to make viewers type
  it once per browser session.
- `REFRESH_MINUTES: 0`: the sheets are read only when the link is opened or **Reload now** is pressed.
  Set a number (for example `5`) to also reload an open dashboard every that many minutes.
- `CACHE_SECONDS: 60`: opens within a minute of the last read reuse it, so several people opening
  the link together get it instantly. **Reload now** always reads fresh. Set `0` to always read fresh.

## After changing the code

Saving is not enough. Click **Deploy → Manage deployments → ✏️ (Edit) → Version: New version → Deploy**.
The link stays the same.

## What it shows

- **Overview**: pieces to bake and confirmed revenue for the next batch, ROAS, budget used, and a
  "Needs attention" list.
- **Operations**: next batch (ship every Monday and Thursday from the launch date in Settings; bake
  and order cut-off the day before), what to bake by flavour, upcoming ship dates, orders, purchase
  list, menu and recipe costs, inventory.
- **Marketing**: ad spend, ROAS, click-through rate, engagement rate against targets; ads and posts.
- **Finance**: cash per account, monthly cash in/out, budget vs actual, latest transactions.

Hidden rows and columns in the sheets are always left out. Customer names, phone numbers,
addresses and tracking numbers are never sent to the page.

## If something goes wrong

- **Slow, and the top says "basic mode"**: the Google Sheets API service is not switched on (step 5).

- **"Some sheets could not be read"**: the account that deployed the script lost access to that file,
  or a tab was renamed. The tab names and ranges are listed in `SOURCES` in Code.gs.
- **Staff see a Google sign-in or "access denied"**: check *Who has access* in the deployment
  (step 7) and redeploy.
