# Marché Tropical: online store redesign

A redesign of [marchetropical.lu](https://www.marchetropical.lu), the African, Caribbean and Asian grocery in Remich, Luxembourg. It is a working front end demo: browse, search, filter, add to cart, save items and go through checkout.

**Open `index.html` in any browser.** It is a single self contained file, so it also works as is on GitHub Pages (Settings, Pages, deploy from the `main` branch).

> Demo only: orders, sign in and forms are not connected to the shop yet. The live store runs on Odoo, so this design would be moved into an Odoo website theme, where the real product catalogue and photos replace the demo data.

## What's in it

* Home: a 5 slide hero carousel that keeps rotating (with a pause button, arrows, dots, swipe and keyboard), shop by kitchen (African, Caribbean, Asian), aisles, popular products with tabs, bulk buys, a delivery zone checker, shop hours and newsletter sign up
* Recipes from our kitchens: 12 recipes (African: jollof rice, attiéké with grilled fish, poulet DG, eru, egusi soup, puff puff; Caribbean: jerk chicken, rice and peas; Asian: Chinese stir fried noodles, chicken biryani, Thai green curry, perfect basmati rice), each with ingredients, method and an add all ingredients to cart button for the products we stock
* Search with live suggestions, results with department, price and brand filters, sorting and pages
* Product pages with gallery, details and a buy box (delivery day, quantity, add to cart, buy now, wishlist)
* Cart with quantity steppers, save for later and a free delivery progress bar
* One page checkout with the delivery zones from the terms of sale (section 7.1): eight zones with minimum orders, fees and free delivery thresholds. Delivery Monday to Friday 20:00 to 22:00 and Saturday during the day until 20:00, orders any time
* Wishlist, account, our store, delivery, contact and terms pages
* English, French and German, switchable from the top bar or the menu; dates follow the chosen language
* Custom illustrations (delivery van, basket, empty states, order confirmation) and motion: scroll reveals, a fly to cart animation, animated tabs and page transitions, all switched off for visitors who prefer reduced motion
* Responsive from phone to desktop; cart, wishlist, language and chosen area are kept in the browser

## Content

* 80 real products with their names, brands, prices and photos from the current shop
* Brand colours from the logo: orange `#FF6500` and green `#0F6D1E`; typeface Inter
* Delivery zones, fees, hours, address and legal details from the current site

## Project layout

```
index.html        built page, open this
build.py          rebuilds index.html from src/ and data/
src/              base.css, theme.css, motion.css, body.html, app.js, i18n.js (EN, FR, DE), recipes.js, illustrations.js, packshot.js
data/             products.json, images.json (embedded product photos), logo.json
assets/logo.png   the Marché Tropical logo
media/            the shop's own buffet photo and videos (sound removed, lightly denoised)
```

After editing anything in `src/` or `data/`, run `python3 build.py`.

## Photography

Lifestyle photos are free to use under the [Unsplash License](https://unsplash.com/license) and are loaded from Unsplash:

* African food spread and jollof with grilled fish: Keesha's Kitchen
* Egusi soup: Tosan Dudun
* Jamaican jerk: Ronise daluz
* Chicken biryani: Super deluxe kitchen
* Spice market: diego fabra
* Fruit stand trader: Omotayo Tajudeen
* Recipe photos (jollof, puff puff, eru, poulet DG, fried fish, rice and peas, noodles, green curry, rice): Unsplash contributors, see the photo IDs in `src/recipes.js`

When a photo cannot load, a matching illustration is shown instead.

## Product photos

Product photos are the shop's own catalogue images, loaded live from the Odoo store (`/web/image/product.template/<id>/image_512`), so they always match what is in the shop. If a photo cannot load, for example offline or inside a sandbox that blocks other websites, the page falls back to an illustrative image from two openly licensed sets, both dedicated to the public domain under CC0 1.0:

* [ingredient-icons](https://github.com/EBf-Studio/ingredient-icons) by Marmalade (npm `@ingredient-icons/core`)
* [Ingredient Atlas](https://github.com/ionmesca/ingredient-atlas) (personal care images)

Products without a fallback photo use a drawn pack illustration (`src/packshot.js`).


## Live store: Vercel + Odoo Online

The site is hosted on Vercel and uses Odoo Online (Custom plan, external API) as its inventory and order system.

* `index.html` is the built site. Rebuild it with `python3 build.py` after editing anything in `src/`.
* `api/products.js` reads published products, prices with VAT, stock and categories from Odoo. Cached at the edge for 2 minutes.
* `api/order.js` checks prices, stock and minimum order again, then creates the customer and a sales order (quotation) in Odoo with the delivery slot in the order note.
* `api/contact.js` turns contact messages into CRM leads and newsletter sign ups into mailing contacts (or plain contacts if those apps are not installed).
* `lib/odoo.js` is the Odoo JSON-RPC client. `lib/zones.json` holds the delivery zones, fees and minimums.
* Outside Vercel (a preview, or opening the file directly) the site falls back to the bundled product list and demo checkout.

### Environment variables (Vercel, Project Settings, Environment Variables)

| Name | Value |
| --- | --- |
| ODOO_URL | https://jubo-service-de-mediation-et-consultance-jsmc.odoo.com |
| ODOO_DB | jubo-service-de-mediation-et-consultance-jsmc |
| ODOO_LOGIN | the login email of the Odoo user who owns the API key |
| ODOO_API_KEY | the API key (Odoo, My Preferences, Account Security, New API Key) |
| ODOO_DELIVERY_PRODUCT_ID | optional: id of a service product used for the delivery fee line |
| ODOO_CONFIRM_ORDERS | optional: `true` confirms orders automatically instead of leaving quotations |
| ODOO_MAILING_LIST_ID | optional: mailing list for newsletter sign ups |

Never commit real values. `.env.example` lists the names.
