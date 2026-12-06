# Jollies Bakery Monitor: Google Apps Script setup

A live dashboard over the "Our Bakeshop!" Google Sheets. Google prepares the numbers in the background every 5 minutes, so the
page opens with them already in it, then checks for newer ones; **Reload now** reads the sheets fresh. It uses **your** Google access. Staff only need
the link: no claude.ai account and no access to the sheet files. It never changes the sheets.

## Set it up (about 10 minutes, once)

1. Go to <https://script.google.com> signed in with the Google account that can open all three
   sheets ([Jollies] Operations, Marketing and Finance), then click **New project**.
2. Rename the project (top left) to `Jollies Bakery Monitor`.
3. **Code.gs**: select everything in the editor, delete it, and paste the contents of `Code.gs`.
4. **Index.html**: click **+** next to *Files* → **HTML**, name it exactly `Index` (the editor adds
   `.html`), delete what is there, and paste the contents of `Index.html`.
4c. **Edit.html**: click **+** next to *Files* → **HTML**, name it exactly `Edit`, and paste the contents of `Edit.html`.
4b. **Order.html**: click **+** next to *Files* → **HTML**, name it exactly `Order`, and paste the contents of `Order.html`.
4d. **Stock.html**: click **+** next to *Files* → **HTML**, name it exactly `Stock`, and paste the contents of `Stock.html`.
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
10. **Make it open instantly**: back in the editor, pick **setupAutoUpdate** in the function menu
    at the top (next to *Debug*), then click **Run**. Allow access if asked. From then on Google
    reads the sheets in the background every 5 minutes and the page opens with numbers already in it.
    Do this once (and again only if you change `SNAPSHOT_MINUTES`).

## Order entry (phone)

The order page is the same link with `?page=order` at the end, for example
`https://script.google.com/macros/s/…/exec?page=order`. Staff can also tap **+ New order** on the
dashboard. Add it to the phone's home screen (Safari: Share → Add to Home Screen).

- Each box or bag becomes one row on the Orders tab, all with the same Order ID: the order date as
  YYMMDD, a dash and that day's running number (`261203-01`, `261203-02`; it starts again at 01 each day). Only the typing columns are filled; the sheet's formula columns are never touched.
- Delivery fee, address and notes go on the first row of the order.
- Set `ORDER_PIN` (top of Code.gs) so only staff can add orders.

## Editing orders (phone)

`<web app link>?page=edit` lists the orders (upcoming first, with search). Tap one to change its
payment and production status, ship date, delivery method and fee, tracking number, address,
customer name and contact, discount and notes, and each box or bag's type and flavours. The
dashboard's order numbers and the **Edit orders** button open the same page.

- Whole-order changes (status, ship date, delivery, customer, discount) go on every row of the order;
  fee, address, notes and tracking go on its first row. Formula columns are never touched.
- Changing the ship date keeps the Order ID. Marking an unpaid order Paid fills in today's date as its
  Payment date (it can be changed), which Finance uses as the day the money came in.
- If someone changed the order in the sheet after it was opened, nothing is saved and the page asks
  to open it again. Adding or removing boxes is still done in the sheet.
- The same `ORDER_PIN` protects saving.

## Stock: purchases, waste and stock counts (phone)

`<web app link>?page=stock` (or the **Stock** button on the dashboard). Pick an item, then:

- **ซื้อเข้า (bought)**: type the number of packs. The page multiplies by the pack size on the Stock
  tab and saves a *Received* row on Stock Log in the item's unit (g / ml / pcs). Items with no pack
  size can be typed in units instead.
- **นับสต็อก (count)**: type what is on the shelf. It saves a *Correction* of counted minus the
  current On hand, so the sheet matches the shelf. Do one count per item when you start.
- **ทิ้ง / เสีย (waste)**: type the amount thrown away; it saves a *Waste* row.

The page also lists what to buy now (tap one to record buying it) and the latest Stock Log rows.
The same `ORDER_PIN` protects saving. Purchases are not copied to Finance.

## Optional settings (top of Code.gs)

- `ORDER_PIN: ''`: a PIN staff type once per browser session before saving orders (for example `'2580'`).

- `PASSCODE: ''`: put a word between the quotes (for example `'jollies2026'`) to make viewers type
  it once per browser session.
- `SNAPSHOT_MINUTES: 5`: how often Google prepares fresh numbers in the background (5, 10, 15 or 30).
  Keep 5 or more: free Google accounts get 90 minutes of background running time a day.
- `FRESHEN_AFTER_SECONDS: 60`: if the prepared numbers are older than this when someone opens the
  page, it shows them straight away and quietly reads the sheets again to swap in the newest.
- `REFRESH_MINUTES: 0`: reload an open page every that many minutes (0 = only on open or **Reload now**).

## After changing the code

Saving is not enough. Click **Deploy → Manage deployments → ✏️ (Edit) → Version: New version → Deploy**.
The link stays the same.

## What it shows

- **Overview**: pieces to bake and confirmed revenue for the next batch, ROAS, budget used, and a
  "Needs attention" list.
- **Operations**: next batch (ship every Monday and Thursday from the launch date in Settings; bake
  and order cut-off the day before), what to bake by flavour, upcoming ship dates, orders, the
  'To buy now' list, menu and recipe costs (from the recipe card on Menu & Recipes), stock.
- **Marketing**: ad spend, ROAS, click-through rate, engagement rate against targets; ads and posts.
- **Finance**: cash per account, monthly cash in/out, budget vs actual, latest transactions.

Hidden rows and columns in the sheets are always left out. Customer names, phone numbers,
addresses and tracking numbers are never sent to the page.

## If something goes wrong

- **Still slow to open**: step 10 (setupAutoUpdate) has not been run, or was run before the latest code was pasted. Run it again.

- **Slow, and the top says "basic mode"**: the Google Sheets API service is not switched on (step 5).

- **"Some sheets could not be read"**: the account that deployed the script lost access to that file,
  or a tab was renamed. The tab names and ranges are listed in `SOURCES` in Code.gs.
- **Staff see a Google sign-in or "access denied"**: check *Who has access* in the deployment
  (step 7) and redeploy.
