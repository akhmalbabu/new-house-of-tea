# ☕ New House of Tea Cafeteria | كافتيريا نيو هوس اوف تي

**A bilingual (English & Arabic) digital cafeteria menu and real-time ordering system, designed for mobile-first use.**

[![Live Website](https://img.shields.io/badge/Live%20Website-Visit%20the%20menu-0A7F54?logo=cloudflare)](https://menu.newhouseoftea.workers.dev/)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=20232A)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Realtime%20data-FFCA28?logo=firebase&logoColor=20232A)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installability%20not%20configured-5A0FC8?logo=pwa&logoColor=white)

## Overview

New House of Tea Cafeteria brings its bilingual menu and ordering workflow to a fast, mobile-first web application. Customers can browse menu items, choose available variants, and send an itemized order through WhatsApp. Store operators manage menu content and order progress with Firebase-authenticated tools.

## Cloud architecture

```text
GitHub (source control & CI/CD)
          |
          +----> Cloudflare (global edge hosting & CDN)
          |
          +----> Google Firebase (real-time Firestore sync & admin authentication)
```

GitHub changes are built with Vite and automatically deployed to Cloudflare Workers. Firebase provides live Firestore data and authentication; the storefront reads menu and store updates as they change.

## Key features

- **Bilingual storefront (EN / AR):** English and right-to-left Arabic menu content, with 51 optimized WebP product images (`#01`–`#51`) and dynamic size or piece variants.
- **Real-time cloud sync:** Firebase Firestore `onSnapshot` listeners keep menu, pricing, stock, store settings, and orders synchronized.
- **Role-based operations:** Firebase-authenticated administration and a live staff order portal support the order flow from `Pending` to `Preparing`, `Ready`, and `Completed`.
- **Direct WhatsApp ordering:** Itemized order details are prepared for WhatsApp checkout at `056-319 3914` / `07-235 9914`.
- **Mobile-first delivery:** Responsive storefront served through Cloudflare edge infrastructure. PWA installation is not currently configured: this repository has no web app manifest or service-worker registration.

## Technology stack

| Area | Technology |
| --- | --- |
| UI | React 19 |
| Build tooling | Vite 6 |
| Styling | Tailwind CSS 4 |
| Authentication and live data | Firebase Authentication and Cloud Firestore |
| Hosting and edge delivery | Cloudflare Workers |
| Product imagery | Optimized WebP |
| Ordering | WhatsApp |
| Application format | Mobile-first React web app; PWA installation is not configured |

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
│   └── images/                 # Product images 01.webp–51.webp
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── firebase.js             # Firebase client configuration
    ├── index.css
    ├── components/             # Storefront, cart, checkout, and menu UI
    ├── data/                   # Initial menu and store data
    ├── pages/                  # Customer, admin, and staff experiences
    └── utils/                  # Pricing, store state, and WhatsApp helpers
```

## Local development

### Prerequisites

- Node.js and npm
- A Firebase project with a web app, Cloud Firestore, and Firebase Authentication enabled

### Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Configure Firebase. The Firebase **web app** configuration is defined in `src/firebase.js`; use the values for your Firebase project there. This client-side configuration identifies the Firebase project and is not a service-account credential. Never put service-account private keys, passwords, or other private credentials in browser code. Review and publish `firestore.rules` in the Firebase Console to protect database access.

3. Start the local development server:

   ```sh
   npm run dev
   ```

4. Create and locally preview a production build:

   ```sh
   npm run build
   npm run preview
   ```

## Deployment

The production site is hosted on Cloudflare Workers. GitHub is connected to the Cloudflare deployment pipeline; pushing an approved change to its configured deployment branch triggers the production build and deployment. The Vite production output is generated in `dist/`.
