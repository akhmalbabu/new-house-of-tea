<div align="center">

# ☕ New House of Tea Cafeteria
### كافتيريا نيو هوس اوف تي

**Bilingual (English & Arabic) digital cafeteria menu, ordering interface, and staff tools**

[![Live Website](https://img.shields.io/badge/Live_Website-menu.newhouseoftea.workers.dev-DC2626?style=for-the-badge&logo=cloudflare&logoColor=white)](https://menu.newhouseoftea.workers.dev/)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

[🌐 Visit Live Website](https://menu.newhouseoftea.workers.dev/) • [✨ Key Features](#key-features) • [🏗️ Architecture](#architecture) • [🚀 Local Setup](#local-development)

</div>

---

## Overview

New House of Tea Cafeteria is a mobile-first digital menu and ordering interface for a cafeteria in Ras Al Khaimah, UAE. The supplied source includes 51 seeded menu items, English and Arabic item/category text, a customer storefront, browser-based admin tools, and a staff point-of-sale view.

> **Source snapshot:** The attached ZIP contains a React/Vite frontend. It does **not** contain a Java backend, Firebase SDK or configuration, remote database integration, PWA manifest/service worker, Dockerfile, or Compose file. The source persists app state in browser `localStorage`. A separate deployment description supplied with the request mentions Firebase, PWA, and Cloudflare services; those deployment claims are recorded below as owner-provided context because they cannot be reproduced or confirmed from this ZIP.

## Quick links

| Link | Description |
| --- | --- |
| [Live demo](https://menu.newhouseoftea.workers.dev/) | Open the deployed storefront |
| [`/admin`](https://menu.newhouseoftea.workers.dev/admin) | Client-side administration portal |
| [`/staff`](https://menu.newhouseoftea.workers.dev/staff) | Client-side staff POS portal |
| [Architecture](#architecture) | Application and deployment flow |
| [Local setup](#local-development) | Run the Vite app locally |
| [API routes and configuration](#routes-and-configuration) | Actual client routes and settings |

## Key features

- 51 seeded menu entries with English and Arabic names, categories, banners, item variants, offer pricing, and `.webp` product imagery.
- Arabic text is displayed alongside English text in the supplied UI. The archive does not show a language switcher or document-wide RTL mode.
- Storefront search and filters, cart quantity management, delivery or pickup details, and order summaries.
- WhatsApp order handoff using a prefilled message. The order is recorded locally before WhatsApp is opened; the app does not call a WhatsApp server API.
- Admin screens for menu, banners, staff, store settings, and order status.
- Staff POS screens for creating counter orders, viewing staff orders, and preparing WhatsApp messages or receipts.
- Browser `localStorage` persistence and same-origin cross-tab synchronization for selected app data.

## Current deployment context

The deployment description supplied with the request identifies the live production setup as Cloudflare Workers/Pages with Google Firebase Authentication and Cloud Firestore, an installable PWA, and automatic deployment from GitHub. It also describes Firestore `onSnapshot` subscriptions for real-time updates. The live website link is included above.

Those services and capabilities are **not present in the attached ZIP**: there are no Firebase packages or config, Firestore/Auth calls, PWA manifest or service worker, Cloudflare Worker/Pages config, or CI workflow. The archive's code path is therefore documented below as the implementation that can be built from this source. Keep the production deployment description only if it reflects a newer, separate production codebase, and add its configuration/source files to the repository when available so that the README can document it reproducibly.

There are also two identity/version differences to reconcile before publishing: the supplied deployment outline says React 18, while this ZIP's lockfile resolves React 19.3.1; the outline names `akhmalbabu/new-house-of-tea`, while the archived Git remote is `akhmalbabu/HFT`.

The following diagram translates the separately supplied production description. It is operational context, not a claim that these integrations can be built from this ZIP:

```mermaid
flowchart LR
  People["Customer and staff devices<br/>mobile web / reported PWA"]
  Live["Cloudflare Workers or Pages<br/>https://menu.newhouseoftea.workers.dev/"]
  ReactApp["React frontend<br/>production source not in ZIP"]
  Auth["Firebase Authentication<br/>reported"]
  Firestore["Cloud Firestore<br/>reported onSnapshot sync"]
  Repo["GitHub repository<br/>reported CI/CD source"]

  People <-->|HTTPS| Live
  Live -->|serves frontend assets| People
  People -->|runs| ReactApp
  ReactApp -->|Firebase client authentication| Auth
  ReactApp -->|Firestore client SDK / onSnapshot| Firestore
  Repo -->|reported automatic deployment| Live
```

```mermaid
sequenceDiagram
  actor User as Customer or staff device
  participant Edge as Cloudflare Workers or Pages
  participant Client as Reported React PWA
  participant Auth as Firebase Authentication
  participant DB as Cloud Firestore

  Note over Edge: Reported live URL: https://menu.newhouseoftea.workers.dev/
  User->>Edge: Request the website
  Edge-->>User: Return the deployed frontend assets
  User->>Client: Open the web app or installed PWA
  Client->>Auth: Authenticate a permitted user
  Auth-->>Client: Return authentication result
  Client->>DB: Subscribe to menu/order data
  DB-->>Client: onSnapshot updates (as described in supplied notes)
  Client-->>User: Render current menu and order state
```

## Architecture

The live URL below is the demo address supplied for this project. The ZIP has a Vercel rewrite file and static-host redirect/header files, but it does not contain Cloudflare Worker configuration, so the exact live hosting setup cannot be established from the archive.

```mermaid
flowchart LR
  Visitor["Customer or staff browser"]
  LiveDemo["Live demo URL<br/>https://menu.newhouseoftea.workers.dev/"]
  App["React 19 single-page app<br/>/, /admin, /staff"]
  Storage["Browser localStorage<br/>nhot_prod_v1_* keys"]
  WhatsApp["WhatsApp handoff<br/>wa.me prefilled message"]
  Java["Java backend<br/>not present in ZIP"]
  Database["Remote database<br/>not present in ZIP"]

  Visitor -->|HTTPS request| LiveDemo
  LiveDemo -->|HTML, JS, CSS, and images| Visitor
  Visitor -->|runs| App
  App -->|reads and writes app state| Storage
  App -->|opens order message| WhatsApp
  App -.->|no API calls in supplied source| Java
  Java -.->|no server data layer in supplied source| Database

  subgraph LocalDocker["Optional local static container example in this README"]
    Source["Vite source and public assets"] --> Build["npm run build"]
    Build --> Dist["dist/ static output"]
    Dist --> Nginx["Nginx container :80"]
    Nginx --> Local["http://localhost:8080"]
  end

  click LiveDemo "https://menu.newhouseoftea.workers.dev/" "Open the live demo"
```

### Customer order sequence

```mermaid
sequenceDiagram
  actor Visitor as Customer / staff
  participant Live as Live deployment
  participant App as React client app
  participant Store as Browser localStorage
  participant Java as Java backend (not in ZIP)
  participant DB as Server database (not in ZIP)
  participant WA as WhatsApp
  participant Docker as Optional Nginx container

  Note over Live: Live demo: https://menu.newhouseoftea.workers.dev/
  Visitor->>Live: Request storefront or /admin or /staff
  Live-->>Visitor: Serve static HTML, JavaScript, CSS, and images
  Visitor->>App: Load app and select a client-side route
  App->>Store: Read persisted state or use seedData defaults
  Store-->>App: Return menu, settings, cart, staff, and orders
  Visitor->>App: Submit a customer or staff order
  App->>Store: Save order in this browser's localStorage
  App->>WA: Open wa.me URL with encoded order text
  WA-->>Visitor: Show the prepared message for review and sending
  Note over Java,DB: No Java service, HTTP API, or remote database calls are implemented in the supplied source.

  opt Optional local Docker preview (requires the sample Dockerfile below)
    Visitor->>Docker: Open http://localhost:8080
    Docker-->>Visitor: Serve the built dist/ static site with SPA fallback
  end
```

## Technology stack

Versions below distinguish the version ranges declared by the project from the versions recorded in `package-lock.json`.

| Area | Project details |
| --- | --- |
| Language | JavaScript ES modules and JSX; no Java source is included |
| UI | React `^19.0.0` (lockfile: `19.3.1`), React DOM `^19.0.0` (lockfile: `19.3.1`) |
| Build/dev server | Vite `^6.0.5` (lockfile: `6.4.6`) with `@vitejs/plugin-react` `^4.3.4` (lockfile: `4.7.0`) |
| Styling | Tailwind CSS `^4.0.0` (lockfile: `4.3.5`) and `@tailwindcss/vite` `^4.0.0` (lockfile: `4.3.5`) |
| Icons | `lucide-react` `^0.469.0` (lockfile: `0.469.0`) |
| Package manager | npm, lockfile version 3 |
| Runtime prerequisite | Node.js versions accepted by the locked Vite package: 18.x, 20.x, or 22+ |
| Java/build system | No Java version, Maven/Gradle build, Spring framework, or Java dependencies are present |
| Data persistence | Browser `localStorage`; no server database or ORM is present |

## Project structure

The archive includes source files, public image assets, and a generated `dist/` build. Numbered image files are listed as a range to keep the tree readable; the archive contains `01.webp` through `51.webp` in each image directory.

```text
.
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── vercel.json
├── .gitignore
├── public/
│   ├── _headers
│   ├── _redirects
│   └── images/
│       └── 01.webp … 51.webp
├── src/
│   ├── main.jsx
│   ├── App.jsx
│   ├── index.css
│   ├── components/
│   │   ├── BrandLogo.jsx
│   │   ├── CartDrawer.jsx
│   │   ├── MenuImage.jsx
│   │   ├── OrderCheckoutForm.jsx
│   │   ├── ProductCard.jsx
│   │   ├── QuickOrderModal.jsx
│   │   └── VariantBottomSheet.jsx
│   ├── data/
│   │   └── seedData.js
│   ├── pages/
│   │   ├── AdminPortal.jsx
│   │   ├── CustomerStorefront.jsx
│   │   └── StaffPortal.jsx
│   └── utils/
│       ├── pricing.js
│       ├── storeContext.jsx
│       └── whatsapp.js
└── dist/
    ├── index.html
    ├── _headers
    ├── _redirects
    ├── assets/
    │   ├── AdminPortal-C8HvPPWW.js
    │   ├── StaffPortal-DGsY3Gpo.js
    │   ├── index-BcOY65nu.js
    │   ├── index-C410hG2p.css
    │   └── save-DfEnnpZB.js
    └── images/
        └── 01.webp … 51.webp
```

`npm run build` regenerates `dist/`. The committed/archive build output is a snapshot and may not match edits made later to `src/`.

## Local development

### Prerequisites

- Node.js 18.x, 20.x, or 22+ and npm.
- No Java installation is required for this frontend project.

### Install and start

Run these commands from the project root:

```bash
npm ci
npm run dev
```

Vite is configured to listen on port `5173` and all network interfaces. Open [http://localhost:5173](http://localhost:5173/).

### Create a production build

```bash
npm run build
```

Vite writes the deployable static site to `dist/`. To preview that build locally:

```bash
npm run preview -- --host 0.0.0.0
```

Vite's preview server uses port `4173` by default; open [http://localhost:4173](http://localhost:4173/).

### Java run command

There is no Java application in this ZIP, so commands such as `mvn spring-boot:run` or `./gradlew bootRun` do not apply. The app is started with the npm/Vite commands above. No Java backend can be started from these files.

## Docker guide

The ZIP does **not** include a Dockerfile or `docker-compose.yml`. The following optional multi-stage Dockerfile builds the Vite app and serves its static output with Nginx. Add this file as `Dockerfile` at the project root before running the Docker commands.

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist/ /usr/share/nginx/html/
RUN printf '%s\n' \
  'server {' \
  '  listen 80;' \
  '  server_name _;' \
  '  root /usr/share/nginx/html;' \
  '  index index.html;' \
  '  location / {' \
  '    try_files $uri $uri/ /index.html;' \
  '  }' \
  '}' > /etc/nginx/conf.d/default.conf
EXPOSE 80
```

It is also useful to add a `.dockerignore` at the project root so local build artifacts and Git metadata are not sent as Docker build context:

```text
node_modules
dist
.git
.DS_Store
```

Build and run the image from the project root:

```bash
docker build -t new-house-of-tea:local .
docker run --rm --name new-house-of-tea -p 8080:80 new-house-of-tea:local
```

The mapping is **host port `8080` → container port `80`**. Open [http://localhost:8080](http://localhost:8080/). Nginx falls back to `index.html` for `/admin` and `/staff`, matching the app's client-side routes. This example packages only the static frontend; it does not add Java services, a database, or persistent shared storage. There is no Compose configuration in the archive.

## Routes and configuration

### Client-side routes

These are browser routes handled by `src/App.jsx`, not backend endpoints:

| Path | Screen |
| --- | --- |
| `/` | Customer storefront |
| `/admin` | Admin portal |
| `/staff` | Staff POS portal |

The project includes a Vercel rewrite in `vercel.json` and a static-host fallback in `public/_redirects` so direct requests to these paths can return `index.html`. The Docker/Nginx sample above includes the equivalent fallback.

### HTTP API endpoints

No REST, GraphQL, or other application API routes/controllers were found. There are no Java controllers, `fetch`/Axios calls, or backend service configuration in the supplied source. Customer and staff orders are manipulated in React state and persisted locally. WhatsApp ordering creates a `wa.me` URL; it is a user-facing external handoff, not an app API endpoint.

### Environment variables and settings

No `.env` files, `VITE_*` variables, or environment-variable reads are present. Vite's checked-in development server settings are:

| Setting | Value |
| --- | --- |
| Dev host | `0.0.0.0` (`host: true`) |
| Dev port | `5173` |
| Production output | `dist/` |

Default store data and initial menu content live in `src/data/seedData.js`. The admin UI can update store settings, menu items, banners, staff accounts, and order status in the current browser profile. The context uses the `nhot_prod_v1_*` `localStorage` key namespace. The WhatsApp recipient and other store details are app settings, not environment variables.

## Data and security considerations

This implementation is a static client app with browser-local data, not a multi-user full-stack service. `localStorage` is scoped to a browser profile and origin; changes do not synchronize across users or devices. Orders, including customer contact and delivery details, are stored in that browser. Clearing site data removes the locally stored app state.

The admin password check runs in frontend code, and the initial `adminPassword` value in `seedData.js` is `admin123`. Staff credentials and login state are also stored client-side. These controls are not server-side authentication and must not be treated as a security boundary. Before using this for real shared operations or sensitive customer data, replace the client-only auth and local persistence with a secured server API, server-side authorization, and durable shared storage.

## Deployment notes

The build output is static and can be served by any static host configured to fall back to `index.html` for `/admin` and `/staff`. The archive includes `vercel.json`, `public/_redirects`, and `public/_headers`; it does not include a Cloudflare `wrangler.toml` or Worker entry point. The live demo link above is included as supplied, but its hosting/deployment pipeline is not defined by the files in this ZIP.
