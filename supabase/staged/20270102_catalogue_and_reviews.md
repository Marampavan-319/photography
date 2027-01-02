# 2 January 2027 — catalogue and reviews

The SQL changes below are already applied and verified in Pavan Supabase. Do **not** reapply them there. For a separate environment still on the previous schema, review the current schema first, back it up, then run the scripts in this order:

1. portal_v2_purchase_reviews_20270102.sql
2. portal_v2_review_eligibility_20270102.sql
3. portal_v2_optional_review_text_20270102.sql
4. portal_v2_catalogue_slogans_20270102.sql

The corresponding rollback test scripts are verification fixtures, not migrations. The slogan update checks the expected 41 exact variant keys and does not change pricing, stock, or media references.

Deploy the matching backend gateway and frontend together after the review migrations. Review eligibility is confirmed payment (except cancelled) or returned/refunded; the rating is required and the written title and description are optional. The support and profile presentation changes do not require a database migration.

Real card saving and payments still await secure payment-gateway integration.
