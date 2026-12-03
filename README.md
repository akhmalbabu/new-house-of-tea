<div align="center">
  <h1>☕ New House of Tea Cafeteria</h1>
  <h3>كافتيريا نيو هوس اوف تي</h3>
  <p>Bilingual English &amp; Arabic Digital Cafeteria Menu, Real-Time Order System &amp; Installable PWA</p>

  <a href="https://menu.newhouseoftea.workers.dev/"><img src="https://img.shields.io/badge/Live%20Website-Visit%20the%20menu-0A7F54?logo=cloudflare" alt="Live Website"></a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=20232A" alt="React">
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Firebase-Firestore%20%26%20Auth-FFCA28?logo=firebase&logoColor=20232A" alt="Firebase">
  <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare">
  <img src="https://img.shields.io/badge/PWA-Installability%20pending-5A0FC8?logo=pwa&logoColor=white" alt="PWA">
</div>

## Overview & key features

New House of Tea Cafeteria is a bilingual digital storefront and real-time ordering system. Customers browse an English and Arabic menu, select available product variants, and prepare itemized WhatsApp orders. Firebase powers live data synchronization and authenticated operations.

| Feature | Description |
| --- | --- |
| Bilingual menu | English and Arabic (RTL) storefront with 51 optimized `.webp` menu images, numbered `#01`–`#51`, and dynamic size or piece variants. |
| Live menu and order sync | Firebase Firestore `onSnapshot` synchronization for menu, pricing, availability, store settings, and orders across connected devices. |
| Role-based operations | Firebase-authenticated management and live order tracking through `Pending` → `Preparing` → `Ready` → `Completed`. |
| WhatsApp checkout | Generates itemized customer orders for `056-319 3914` / `07-235 9914`. |
| PWA | Mobile-first experience. The current repository does not include a web app manifest or service-worker registration, so browser installation is not yet configured. |

## Cloud architecture

```text
+----------------------------------+
| GitHub                           |
| akhmalbabu/new-house-of-tea       |
| Source control and CI/CD         |
+----------------+-----------------+
                 |
                 v
+----------------+-----------------+       +------------------------------+
| Cloudflare Workers / Pages       |------>| Google Firebase              |
| menu.newhouseoftea.workers.dev   |       | Firestore (live sync) & Auth |
| Global edge hosting and CDN     |       +------------------------------+
+----------------------------------+
```

GitHub is connected to the Cloudflare deployment pipeline. The Vite production build is served at the live storefront, while Firebase provides Firestore synchronization and Authentication.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19 |
| Build | Vite 6 |
| Styling | Tailwind CSS 4 |
| Database | Firebase Cloud Firestore |
| Authentication | Firebase Authentication |
| Hosting and CDN | Cloudflare Workers |
| Ordering | WhatsApp |
| Images | Optimized WebP |

## Project structure

```text
.
├── index.html
├── package.json
├── vite.config.js
├── firestore.rules
├── public/
│   ├── _headers
│   ├── _redirects
│   └── images/                 # 01.webp through 51.webp
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── firebase.js             # Firebase web app configuration
    ├── index.css
    ├── components/             # Menu, cart, checkout, and storefront UI
    ├── data/                   # Initial menu and store data
    ├── pages/                  # Customer and role-based operations
    └── utils/                  # Pricing, store state, and WhatsApp helpers
```

## Local development & store details

### Requirements

- Node.js and npm
- A Firebase project with a web app, Cloud Firestore, and Firebase Authentication enabled

### Run locally

```sh
git clone https://github.com/akhmalbabu/new-house-of-tea.git
cd new-house-of-tea
npm install
npm run dev
```

The Firebase web app configuration is in `src/firebase.js`. For a different Firebase project, use its web app configuration there. This client-side configuration is not a service-account credential; never put service-account private keys or other private credentials in browser code. Publish and maintain `firestore.rules` in the Firebase Console to protect database access.

Build and preview the production bundle:

```sh
npm run build
npm run preview
```

### Cafeteria details

- **Address:** Opp. Al Naeem Mall / Carrefour, Al Dhait Airport Road, Ras Al Khaimah, UAE
- **Phone:** 056-319 3914 | 07-235 9914
- **Instagram:** @newhouseoftea_rak
- **Live Website:** [https://menu.newhouseoftea.workers.dev/](https://menu.newhouseoftea.workers.dev/)
