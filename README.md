# NNStore — Pre-Launch Menswear Storefront & Demand Dashboard

NNStore is a pre-launch premium menswear storefront designed to validate customer demand before ordering initial inventory. It implements both the **Round 2 Storefront** (10-product catalog, accessible `Notify me` flow, AI Product Finder) and the **Final Round Demand Admin Dashboard** (deduplicated product & category analytics, empty/sample data states, and CSV export).

## Currency & Catalog

All prices are listed consistently in **Indian Rupees (INR, ₹)** across **10 products** (2 per category):

- **Shirts:** *Ivory Poplin Everyday Shirt* (White, `₹890`) · *Oxford Tailored Dress Shirt* (Slate Blue, `₹1,450`)
- **Hoodies:** *Classic Heavyweight Hoodie* (Charcoal, `₹2,490`) · *Loopback Fleece Pullover Hoodie* (Stone, `₹2,890`)
- **Jackets:** *Structured Chore Jacket* (Olive, `₹4,950`) · *Merino Wool Overshirt Jacket* (Navy, `₹6,200`)
- **T-shirts:** *Supima Crewneck Tee* (White, `₹750`) · *Relaxed Heavy Jersey Tee* (Black, `₹950`)
- **Gym wear:** *Tech Stretch Training Tee* (Graphite, `₹1,190`) · *Tapered Performance Joggers* (Obsidian, `₹1,690`)

Every product includes a stable ID (`shirt-01` through `gym-02`), color, category, fabric weight, price, visual presentation, and **Coming soon** status.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables by copying `.env.example` to `.env` and supplying your Gemini API key:
   ```bash
   GEMINI_API_KEY="your-gemini-api-key"
   ```
3. Start the full-stack server (Express API + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```
4. For production builds:
   ```bash
   npm run build
   npm start
   ```

## AI Product Finder Configuration & Example Queries

The AI Product Finder runs server-side via `POST /api/assistant` using the `@google/genai` SDK (`ai.interactions.create` with `model: "gemini-helium"` and structured JSON Schema output). The API key stays strictly on the server in `process.env.GEMINI_API_KEY`.

Try these example queries from the **Ask product finder** button in the bottom-right corner:
- `White shirt` → Returns *Ivory Poplin Everyday Shirt* (`₹890`)
- `Shirts under 1000` → Returns *Ivory Poplin Everyday Shirt* (`₹890`), excluding *Oxford Tailored Dress Shirt* (`₹1,450`)
- `White shirts under 1000` → Applies both color and strict price (`< 1000`) filters
- `Purple jacket under 100` → Returns a clear zero-match response with category context and clickable refinement suggestions

## Where Interests Are Saved & Deduplication

- Interest records persist on the server in `data/interests.json` via `/api/interests` and survive page refreshes.
- The active demo **Shopper ID** persists in `localStorage` under `nnstore_shopper_id` and can be toggled between **Shopper A**, **Shopper B**, and **Shopper C** directly in the storefront toolbar or Admin Dashboard to verify deduplication:
  1. Shopper A selects **Classic Heavyweight Hoodie** → count becomes `1`
  2. Shopper A selects it again → feedback explains they are already registered; count stays `1`
  3. Shopper B selects **Classic Heavyweight Hoodie** → count becomes `2`
- Category totals sum the unique counted interests across the products in each category.
- The Admin Dashboard starts with a clear **empty state** when no records exist, and provides a **Load sample data** action whose entries are explicitly labeled `Sample data` separately from `Live demo` entries.

## One Key Design Decision

**Two-stage AI constraint extraction + deterministic catalog filtering.** Rather than asking the LLM to recite product names and prices freehand (which risks hallucinated prices or boundary mistakes like returning a `₹1,450` shirt for `"Shirts under 1000"`), Gemini parses the natural-language request into strict structured JSON constraints (`category`, `colors`, `maxPrice`, `priceOperator`, `minPrice`, `keywords`). The server then runs a deterministic TypeScript filter against the authoritative 10-product catalog. This guarantees exact INR price comparisons, honest zero-match responses when colors like `"purple"` are absent, and zero invented SKUs.

## Known Notes for Reviewers

- Five catalog slots use custom-generated studio photography; the remaining five secondary silhouettes use matching architectural SVG studio plates on the same warm-stone backdrop to preserve visual consistency.
- File-based persistence (`data/interests.json`) keeps setup zero-friction for local review and single-instance previews; a production multi-instance deployment would swap the read/write helpers in `server.ts` for a managed database.
