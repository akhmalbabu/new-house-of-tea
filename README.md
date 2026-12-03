<div align="center">

# ☕ New House of Tea Cafeteria
### كافتيريا نيو هوس اوف تي

**Bilingual (English & Arabic) Digital Cafeteria Menu, Real-Time Order System & Installable Progressive Web App (PWA)**

[![Live Website](https://img.shields.io/badge/Live_Website-menu.newhouseoftea.workers.dev-DC2626?style=for-the-badge&logo=cloudflare&logoColor=white)](https://menu.newhouseoftea.workers.dev/)
[![React](https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-Fast_Build-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore_&_Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-Styled-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![PWA](https://img.shields.io/badge/PWA-Installable_App-16A34A?style=for-the-badge&logo=pwa&logoColor=white)](https://menu.newhouseoftea.workers.dev/)

[🌐 Visit Live Website](https://menu.newhouseoftea.workers.dev/) • [✨ Key Features](#-key-features) • [🏗️ Cloud Architecture](#️-cloud-architecture) • [🚀 Local Setup](#-local-development)

</div>

---

## 📖 Overview

**New House of Tea Cafeteria** is a mobile-first digital menu and live order management web application built for fast-paced cafeteria operations in **Ras Al Khaimah, UAE**. Engineered for ultra-fast loading on mobile networks, it combines a bilingual **English & Arabic (RTL)** storefront with real-time cloud synchronization via **Google Firebase** and global edge delivery on **Cloudflare**.

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| **🌍 Full Bilingual Support (EN / AR)** | Seamless switching between **English** and **Right-to-Left (RTL) Arabic** across all menu items, categories, modals, and checkout flows. |
| **🍔 51-Item Visual Catalog** | Complete 51-item digital menu (`#01`–`#51`) featuring compressed `.webp` studio photography, dynamic size/piece variants, and real-time stock status. |
| **⚡ Real-Time Cloud Sync** | Powered by **Firebase Firestore (`onSnapshot`)**—menu prices, stock availability, and customer orders synchronize instantaneously across all devices. |
| **🔐 Role-Based Management** | Secured with **Firebase Authentication** for centralized menu, pricing, and staff control, alongside a dedicated real-time order workflow (`Pending` → `Preparing` → `Ready` → `Completed`). |
| **📲 Direct WhatsApp Ordering** | Smart cart with automated itemized order formatting sent directly to the cafeteria's official WhatsApp line. |
| **📱 Installable PWA** | Configured with Web App Manifest, custom icons, and edge caching so customers and staff can install it directly to Android and iOS Home Screens. |

---

## 🏗️ Cloud Architecture

```text
┌──────────────────────────┐      HTTPS / Edge CDN       ┌──────────────────────────┐
│  Customer & Staff Devices│ ◄─────────────────────────► │   Cloudflare Workers /   │
│   (Mobile Web & PWA)     │                             │   Pages Global Network   │
└────────────┬─────────────┘                             └────────────▲─────────────┘
             │                                                        │
             │ Real-Time Sync (onSnapshot) & Auth                     │ Auto CI/CD Deploy
             ▼                                                        │
┌──────────────────────────┐                             ┌────────────┴─────────────┐
│    Google Firebase       │                             │    GitHub Repository     │
│  • Cloud Firestore DB    │                             │   (akhmalbabu/new-house- │
│  • Firebase Auth         │                             │          of-tea)         │
└──────────────────────────┘                             └──────────────────────────┘
