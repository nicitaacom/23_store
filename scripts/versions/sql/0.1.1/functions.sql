-- =================================== 🗄️ DB BACKUP ===================================

DO $create_function$
BEGIN
  IF to_regprocedure('public.backup_23_tables()') IS NULL THEN
    CREATE FUNCTION public.backup_23_tables()
    RETURNS jsonb
    LANGUAGE sql
    SECURITY DEFINER
    SET search_path = pg_catalog
    AS $$
      SELECT jsonb_build_object(
        '23_users',           (SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM public."23_users" t),
        '23_users_cart',      (SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM public."23_users_cart" t),
        '23_categories',      (SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM public."23_categories" t),
        '23_category_views',  (SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM public."23_category_views" t),
        '23_products',        (SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM public."23_products" t),
        '23_tickets',         (SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM public."23_tickets" t),
        '23_messages',        (SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM public."23_messages" t)
      );
    $$;
  END IF;
END $create_function$;

REVOKE ALL ON FUNCTION public.backup_23_tables() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.backup_23_tables() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backup_23_tables() TO service_role;

-- =================================== ❤️ PRODUCT LIKES / ⭐ RATINGS ===================================

DO $create_function$
BEGIN
  IF to_regprocedure('public.increment_product_likes(VARCHAR, INTEGER)') IS NULL THEN
    CREATE FUNCTION public.increment_product_likes(p_id VARCHAR, delta INTEGER)
    RETURNS INTEGER
    LANGUAGE sql
    AS $$
      UPDATE public."23_products"
      SET likes_count = GREATEST(0, likes_count + delta)
      WHERE id = p_id
      RETURNING likes_count;
    $$;
  END IF;
END $create_function$;

DO $create_function$
BEGIN
  IF to_regprocedure('public.add_product_rating(VARCHAR, INTEGER)') IS NULL THEN
    CREATE FUNCTION public.add_product_rating(p_id VARCHAR, stars INTEGER)
    RETURNS public."23_products"
    LANGUAGE sql
    AS $$
      UPDATE public."23_products"
      SET rating_sum = rating_sum + LEAST(5, GREATEST(1, stars)),
          rating_count = rating_count + 1
      WHERE id = p_id
      RETURNING *;
    $$;
  END IF;
END $create_function$;

GRANT EXECUTE ON FUNCTION public.increment_product_likes(VARCHAR, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_product_rating(VARCHAR, INTEGER) TO anon, authenticated;

-- =================================== ↻ REPLENISHMENT REQUESTS ===================================
-- How many buyers asked the owner to restock a sold-out product. One column on the product, raised
-- by one per click on "Request replenishment".

DO $create_function$
BEGIN
  IF to_regprocedure('public.increment_product_replanishment_requests(VARCHAR)') IS NULL THEN
    CREATE FUNCTION public.increment_product_replanishment_requests(p_id VARCHAR)
    RETURNS INTEGER
    LANGUAGE sql
    AS $$
      UPDATE public."23_products"
      SET replanishment_requests_count = replanishment_requests_count + 1
      WHERE id = p_id
      RETURNING replanishment_requests_count;
    $$;
  END IF;
END $create_function$;

GRANT EXECUTE ON FUNCTION public.increment_product_replanishment_requests(VARCHAR) TO anon, authenticated;



-- =================================== 👁️ CATEGORY VIEWS ===================================

DO $create_function$
BEGIN
  IF to_regprocedure('public.increment_category_view(TEXT, UUID, INTEGER)') IS NULL THEN
    CREATE FUNCTION public.increment_category_view(p_user_id TEXT, p_category_id UUID, p_delta INTEGER DEFAULT 1)
    RETURNS void
    LANGUAGE sql
    AS $$
      INSERT INTO public."23_category_views" (user_id, category_id, view_count, last_viewed_at)
      VALUES (p_user_id, p_category_id, p_delta, NOW())
      ON CONFLICT (user_id, category_id)
      DO UPDATE SET
        view_count = "23_category_views".view_count + p_delta,
        last_viewed_at = NOW();
    $$;
  END IF;
END $create_function$;

GRANT EXECUTE ON FUNCTION public.increment_category_view(TEXT, UUID, INTEGER) TO anon, authenticated;

DO $create_function$
BEGIN
  IF to_regprocedure('public.approve_ai_price_proposal(UUID, TEXT)') IS NULL THEN
    CREATE FUNCTION public.approve_ai_price_proposal(
      p_proposal_id UUID,
      p_new_price_id TEXT
    )
    RETURNS JSONB
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_catalog
    AS $$
    DECLARE
      proposal public."23_ai_price_proposals"%ROWTYPE;
      product public."23_products"%ROWTYPE;
    BEGIN
      SELECT *
      INTO proposal
      FROM public."23_ai_price_proposals"
      WHERE id = p_proposal_id
      FOR UPDATE;

      IF proposal.id IS NULL THEN
        RAISE EXCEPTION 'Price proposal not found';
      END IF;
      IF auth.uid() IS NULL OR proposal.owner_id <> auth.uid() THEN
        RAISE EXCEPTION 'Forbidden';
      END IF;
      IF proposal.status <> 'pending' THEN
        RAISE EXCEPTION 'Price proposal is no longer pending';
      END IF;

      SELECT *
      INTO product
      FROM public."23_products"
      WHERE id = proposal.product_id
      FOR UPDATE;

      IF product.id IS NULL OR product.owner_id <> proposal.owner_id THEN
        RAISE EXCEPTION 'Product not found';
      END IF;
      IF product.price <> proposal.current_price
        OR product.ai_price_baseline IS DISTINCT FROM proposal.baseline_price THEN
        RAISE EXCEPTION 'Product price changed after this proposal was created';
      END IF;
      IF proposal.proposed_price NOT BETWEEN round(proposal.baseline_price * 0.875, 2)
        AND round(proposal.baseline_price * 1.125, 2) THEN
        RAISE EXCEPTION 'Proposed price is outside the baseline band';
      END IF;

      UPDATE public."23_products"
      SET price = proposal.proposed_price,
          price_id = p_new_price_id,
          variants = proposal.proposed_variants
      WHERE id = product.id;

      UPDATE public."23_ai_price_proposals"
      SET status = 'approved', reviewed_at = NOW()
      WHERE id = proposal.id;

      UPDATE public."23_ai_price_proposals"
      SET status = 'expired', reviewed_at = NOW()
      WHERE product_id = product.id
        AND id <> proposal.id
        AND status = 'pending';

      RETURN jsonb_build_object(
        'product_id', product.id,
        'old_price_id', product.price_id,
        'price', proposal.proposed_price
      );
    END;
    $$;
  END IF;
END $create_function$;

REVOKE ALL ON FUNCTION public.approve_ai_price_proposal(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_ai_price_proposal(UUID, TEXT) TO authenticated;

DO $create_trigger$
BEGIN
  IF to_regprocedure('public."23_record_version_email_sent"()') IS NULL THEN
    CREATE FUNCTION public."23_record_version_email_sent"()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = pg_catalog
    AS $$
    BEGIN
      NEW.sent_at := now();
      RETURN NEW;
    END;
    $$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public."23_version_email_deliveries"'::regclass
      AND tgname = '23_record_version_email_sent'
  ) THEN
    CREATE TRIGGER "23_record_version_email_sent"
      BEFORE UPDATE OF status ON public."23_version_email_deliveries"
      FOR EACH ROW WHEN (OLD.status = 'pending' AND NEW.status = 'sent')
      EXECUTE FUNCTION public."23_record_version_email_sent"();
  END IF;
END $create_trigger$;

REVOKE ALL ON FUNCTION public."23_record_version_email_sent"() FROM PUBLIC, anon, authenticated;
