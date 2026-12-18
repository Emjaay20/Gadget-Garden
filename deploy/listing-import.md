# Import a supplier listing

## Two-minute demo

Sign in as an inventory manager and open **Inventory → Add Product → Serialised Machine**. Copy the block below and click **Fill from clipboard**. If clipboard permission is unavailable, paste into **Start with a listing** and click **Fill fields**.

```text
Open-Box,
*ALIENWARE M16 R2*
16" QHD+ 240Hz IPS Display
Intel Ultra 7 155H
*16GB RAM / 1TB SSD*
NVIDIA GeForce RTX 4070
8GB Dedicated Graphics Card
AlienFX RGB Keyboard
Boxed with charger
N2.4M
```

Check the model, gaming category, 16 GB RAM, 1 TB SSD, 8 GB graphics memory, open-box condition and ₦2,400,000 price. The parser works locally on one device at a time. It preserves filled fields. Unknown formats may require manual edits.

Leave the manufacturer link blank and choose **Find media & draft copy**. The local index includes [Dell’s page for the M16 R2](https://www.dell.com/en-us/shop/alienware-m16-laptop/spd/alienware-m16-r2-laptop). Check the model and image permissions, preview any YouTube results and review both pieces of writing before applying them. Selected remote images remain links and appear as reference photos. Upload your own photos to show the condition of the actual machine. The short description also feeds the product page’s search metadata.

**Stop here for a demo.** Creating the product saves an active catalogue entry. If **Add one device to available stock on save** is checked, enter a unique stock code, confirm the selling price and condition, then save only if the machine is available to sell. Uncheck it to receive the device later.

## Server setup

Set secrets in the backend runtime environment. Local development reads `backend/.env`. With Docker Compose set the variables in the deployment environment before creating the container.

| Variable | Purpose |
| --- | --- |
| `SMARTCRAWL_URL` | Smart Crawler base URL, e.g. `https://smart-crawler.aetherhost.app`, without a trailing API path |
| `SMARTCRAWL_API_KEY` | Dedicated user key for the store. Guest sessions have limited quota. |
| `GROQ_API_KEY` and `GROQ_MODEL` | Optional copywriting using the existing Groq integration. |

Run the PostgreSQL migration for open-box devices and long image URLs, then refresh Laravel's config cache. The Docker entrypoint runs both steps on startup. Confirm the app can reach Smart Crawler and that the key has available quota before a hosted demo.

Only the model, hardware fields and optional page URL go to the preview API. Search runs locally. Smart Crawler receives the selected page URL, and Groq receives the model and hardware fields. Check that these fields contain only product data. The raw clipboard text is never passed as a separate field. The preview does not write inventory.

Supervisor runs `php artisan listings:index --daily` on startup and daily. Run `php artisan listings:index` for a one-time refresh. This reads fixed manufacturer sitemaps for Lenovo, Apple, Samsung, ASUS and Dell. Failed refreshes leave existing entries usable for up to 30 days. A small archive covers older products. A verified manufacturer link without query parameters can be reused for 90 days. Successful media lookups are cached for seven days. Videos come from the product page or curated review links. If the model is missing, supply its official product page. This search covers the indexed catalogues only.

Use the repository Compose configuration with project name `aetherhost-gadgetsgarden` for this installation. Verify that the running app mounts `gadgetsgarden_gg_pgdata` and `gadgetsgarden_gg_storage` and serves port 80 before a release. A generic Docker deployment can omit these volumes. Existing owner accounts are preserved. Set `OWNER_PASSWORD` for initial account creation on a fresh installation.

The supported manufacturer domains are in `backend/app/Services/ListingAssistant.php`. Lookup checks page titles and filters common irrelevant images, but cannot guarantee a match. Pages that require JavaScript, block requests or serve unsupported image hosts may yield no photos. Use manual upload in those cases.

## Checks

- From `backoffice` with Node 22.20 or compatible, run `node --experimental-strip-types --test tests/listing-import.test.mjs`.
- From `backend` with a dedicated PostgreSQL test database, run `php artisan test --filter=ListingAssistantTest`. The tests simulate external providers.
- Run `npm run build` separately in `backoffice` and `storefront`.
