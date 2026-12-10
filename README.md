# Dastarkhwan restaurant system (pilot, 5 tables)
Needs Node 18+. No packages to install.
1. Run: `OWNER_PIN=... KITCHEN_PIN=... WAITER_PIN=... CASHIER_PIN=... node server.js` (unset PINs are generated and printed).
2. Open http://<computer-LAN-IP>:3000 (not localhost, so QR codes work on phones). Sign in as owner and print the QR page from the browser.
3. Test: `node --test test.js`
Data is saved in data.json; back it up daily. Deleting it resets everything and changes the QR codes.
Use on a private Wi-Fi only: there is no HTTPS. Menu prices and stock are sample values.
A photographed QR link stays valid, so staff should check that orders come from seated guests.
Not included: PostgreSQL/Next.js, taxes, discounts, split bills, refunds, expenses, suppliers, staff accounts, shifts, reports, images, menu editing screen, ratings.
