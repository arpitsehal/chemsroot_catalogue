# Chems Root Pharmaceutical — B2B Product Catalog

A professional, feature-rich B2B pharmaceutical product catalog designed for pharmaceutical distributors and PCD franchises.

![Chems Root Logo](assets/logo.jpg)

## 🌟 Key Features

### 📖 Catalog
- **Dynamic Product Grid**: Clean, professional layout with high-quality product cards.
- **Product Details**: Click a product for its composition, packaging, specialty and visual aid.
- **Image Zoom**: Click the image in the details window to see it larger.
- **Search & Filter**: Search bar combined with product type, medical specialty and visual aid filters.
- **Image Downloads**: Save any product photo or visual aid in one click.
- **Downloadable Catalogue**: Printable product list for customers.

### 🛠️ Admin Dashboard
- **Product Management**: Full CRUD (Create, Read, Update, Delete) operations for the entire catalog.
- **Bulk Upload**: Import hundreds of products instantly using CSV bulk upload.
- **Category & Label Management**: Create custom categories and medical specialties on the fly.

## 🛠️ Technology Stack
- **Frontend**: HTML5, Vanilla CSS3 (clean light-pharma design system), Modern JavaScript (ES Modules).
- **Architecture**: `app.js` was refactored from a single 1,700-line file into focused ES modules under `js/`.
- **Libraries**: `@supabase/supabase-js` is **lazy-loaded on demand** (dynamic `import` from a CDN) so it never blocks first paint.
- **Storage**: `localStorage` (offline-first), with optional Supabase sync that runs in the background after the page has already rendered.
- **Design**: Responsive, accessible light UI with smooth transitions and micro-animations.

### 📁 Project Structure
```
index.html          Markup + module entry point
index.css           Light-pharma design system
admin/index.html    Sends /admin to the admin login
js/
  main.js           Entry point: bootstraps render + wires events
  store.js          Central state + localStorage persistence
  dom.js            Cached DOM references
  data.js           Seed products, categories, labels, constants
  catalog.js        Product grid, filters, search
  admin.js          Admin login, product CRUD, bulk CSV
  download.js       Product photo / visual aid downloads
  exports.js        Printable product / image catalogues
  supabase.js       Lazy Supabase sync layer
  utils.js          Toasts, dates, search highlighting
```

## 🚀 Getting Started

### Installation
The app now uses **ES Modules**, which browsers only load over `http(s)://` — not by double-clicking the file (`file://`). Serve the folder with any static server:

1. Clone the repository:
   ```bash
   git clone https://github.com/your-username/chems-root-catalog.git
   cd chems-root-catalog
   ```
2. Start a local server (pick one):
   ```bash
   npx serve .          # Node
   python -m http.server # Python 3
   ```
   …or use the VS Code **Live Server** extension. Then open the printed URL (e.g. `http://localhost:3000`).

### Deployment
The application is ready for instant deployment to static hosting platforms:
- **Netlify**: Drag and drop the folder to Netlify Drop.
- **GitHub Pages**: Push the code to a repository and enable Pages in settings.
- **Vercel**: Link your GitHub repository for automatic deployments.

## 🔒 Admin access
The admin panel is at `/admin` (for example `http://localhost:3000/admin`). The catalogue has no link to it.

Admins log in with a Supabase email and password. The database, not the website, decides who is an admin: visitors can only read products (without rates), and only users in the `admins` table can change anything.

To set up a database, or add another admin, follow the steps at the top of `supabase_admin_security.sql`. To remove an admin, delete their user in Supabase (Authentication > Users).

---

© 2026 Chems Root Pharmaceutical. All rights reserved.
