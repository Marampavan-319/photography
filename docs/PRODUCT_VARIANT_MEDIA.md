# Product variant media

Individual product galleries are loaded from `public.photo_images` through the existing public catalogue gateway, not from a shared product array.

- Attach one row per file and exact `variant_sku`. The database foreign key also verifies the SKU belongs to the specified `entity_id`.
- Use `catalogue-images` or `website-media` for images, and `catalogue-videos` for public product videos. Private customer uploads are never included.
- Use `thumbnail` for the primary image, `gallery` for additional images, and `video` for videos. Videos cannot be primary. The unique primary index permits only one active primary per variant.
- Upload each file under a distinct Storage path; the unique attachment constraint prevents duplicate associations within the same variant. Reusing a file for multiple capacity SKUs of the same size is supported where the picture depicts the same variant.
- Set `display_order` to arrange the remaining images and videos; the primary image comes first, then display order, then ID as a deterministic tie-breaker. Set `is_active=false` to hide media without deleting its Storage object.
- The frontend paginates media, renders one consistent gallery rail and uses stable file selection when items are added or reordered. Selecting a different variant resets the selection to its first media item. Nothing is borrowed from another size's gallery.
- Adding media to the corresponding SKU requires no new schema or frontend code. A future Admin upload/edit workflow should write these same records and keep the Storage files and metadata synchronized.

Current demo: seven silent MP4 sample objects, one per first size variant; A3 uses the same preview across its four photo capacities. Existing catalogue files remain unchanged.

## Combo collection media and direct checkout
- Use the exact inventory SKU (base or upgrade) with the combo option entity ID. All 41 current combo SKUs have an active primary image. Ten first base editions have their own silent MP4 demo in the public catalogue-videos bucket at combo-demo/<option-id>.mp4.
- New images and videos can be appended to the same SKU with display_order. No option borrows media from another option or upgrade. Existing entity-level catalogue covers are retained for listing displays.
- Combo Add to Cart and Buy Now reuse the same server-backed pricing, stock, and per-product submission contract. Buy Now keeps an owner-scoped temporary selection in memory, preserving the separate saved cart; authentication is required to confirm an order. A refreshed/expired selection must be selected again rather than falling back to the cart.
- Data migration: portal_v2_combo_variant_media_20261230.sql. The demo files must be uploaded to the existing catalogue-videos bucket before applying it.
