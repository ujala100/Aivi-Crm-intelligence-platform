-- =============================================================================
-- AIVI Revenue OS v4.0 — Local Development Seed Data (Idempotent)
-- Usage: psql "$DATABASE_URL" -f apps/api/src/db/seeds/dev_seed.sql
-- WARNING: Synthetic test data ONLY. Never run against production.
-- =============================================================================

INSERT INTO crm_users (uid, email, full_name, role, assigned_products, territories, dialer_agent_id, is_active)
VALUES
  ('seed_super_admin', 'founder.demo@example.invalid', 'Demo Founder', 'super_admin', ARRAY['campus', 'hmw'], ARRAY['All'], NULL, TRUE),
  ('seed_admin',       'admin.demo@example.invalid',   'Demo Admin',   'admin',       ARRAY['campus', 'hmw'], ARRAY['North', 'West'], NULL, TRUE),
  ('seed_rep_1',       'rep1.demo@example.invalid',    'Demo Rep One', 'associate',   ARRAY['campus', 'hmw'], ARRAY['Uttar Pradesh'], 'agent_demo_01', TRUE),
  ('seed_rep_2',       'rep2.demo@example.invalid',    'Demo Rep Two', 'associate',   ARRAY['campus'],        ARRAY['Maharashtra'],   'agent_demo_02', TRUE)
ON CONFLICT (uid) DO NOTHING;

-- Skip re-inserting accounts if seed records already exist
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM crm_accounts WHERE import_batch_id = 'dev-seed-v4') THEN
    RETURN;
  END IF;

  INSERT INTO crm_accounts (
    workspace, name, stage, stage_key, import_batch_id, assigned_rep_uid, claimed_at,
    last_activity_at, next_callback_at,
    primary_contact_name, primary_contact_role, primary_email, primary_phone, phone_normalized,
    linkedin_url, website_url, website_domain, state_region, city,
    pricing_slab, deal_value_inr, channel_partner, tech_stack, security_score, missing_headers_count,
    disqualified_reason, demo_scheduled_at, demo_link, mou_sent_at, mou_signed_at, pilot_started_at, closed_won_at
  ) VALUES
    -- Campus OS sample leads across key stages
    ('campus', 'Example Engineering Institute', 1, 'start', 'dev-seed-v4', NULL, NULL,
      NOW() - INTERVAL '1 day', NULL,
      'Dr. A. Sharma', 'TPO', 'tpo.demo1@example.invalid', '+91 90000 00001', '9000000001',
      'https://www.linkedin.com/in/demo-tpo-1', 'https://example-eng.edu.invalid', 'example-eng.edu.invalid', 'Uttar Pradesh', 'Lucknow',
      'pro_flagship', 249999, 'Direct', '{}', NULL, NULL,
      NULL, NULL, NULL, NULL, NULL, NULL, NULL),

    ('campus', 'Sample College (Missing Contact)', 1, 'start', 'dev-seed-v4', NULL, NULL,
      NOW() - INTERVAL '2 days', NULL,
      'Placement Office', 'Admin', 'info.demo2@example.invalid', NULL, NULL,
      NULL, 'https://sample-college.edu.invalid', 'sample-college.edu.invalid', 'Rajasthan', 'Jaipur',
      'starter', 99999, 'Direct', '{}', NULL, NULL,
      NULL, NULL, NULL, NULL, NULL, NULL, NULL),

    ('campus', 'NorthTech University (Stalled Stage 2)', 2, 'follow_up', 'dev-seed-v4', 'seed_rep_1', NOW() - INTERVAL '12 days',
      NOW() - INTERVAL '10 days', NOW() - INTERVAL '1 day',
      'Prof. R. Verma', 'Dean', 'dean.demo3@example.invalid', '+91 90000 00003', '9000000003',
      NULL, NULL, NULL, 'Delhi', 'New Delhi',
      'growth', 179999, 'Grras Solutions', '{}', NULL, NULL,
      NULL, NULL, NULL, NULL, NULL, NULL, NULL),

    ('campus', 'Metro Campus (Scheduled Demo)', 5, 'scheduled_demo', 'dev-seed-v4', 'seed_rep_1', NOW() - INTERVAL '5 days',
      NOW() - INTERVAL '4 hours', NOW() + INTERVAL '2 days',
      'Ms. K. Nair', 'Principal', 'principal.demo4@example.invalid', '+91 90000 00004', '9000000004',
      NULL, NULL, NULL, 'Maharashtra', 'Pune',
      'university_enterprise', 450000, 'Direct', '{}', NULL, NULL,
      NULL, NOW() + INTERVAL '2 days', 'https://meet.example.invalid/demo-campus-4', NULL, NULL, NULL, NULL),

    ('campus', 'ClosedWon Polytechnic', 10, 'final_stage', 'dev-seed-v4', 'seed_rep_2', NOW() - INTERVAL '30 days',
      NOW() - INTERVAL '3 days', NULL,
      'Mr. V. Rao', 'Director', 'dir.demo5@example.invalid', '+91 90000 00005', '9000000005',
      NULL, NULL, NULL, 'Karnataka', 'Bengaluru',
      'pro_flagship', 249999, 'Seventh Sense', '{}', NULL, NULL,
      NULL, NOW() - INTERVAL '20 days', NULL, NOW() - INTERVAL '14 days', NOW() - INTERVAL '10 days', NOW() - INTERVAL '7 days', NOW() - INTERVAL '3 days'),

    ('campus', 'OptedOut Institute', 0, 'not_interested', 'dev-seed-v4', NULL, NULL,
      NOW() - INTERVAL '6 days', NULL,
      'Office', 'TPO', 'optedout.demo6@example.invalid', '+91 90000 00006', '9000000006',
      NULL, NULL, NULL, 'Gujarat', 'Ahmedabad',
      'starter', 99999, 'Direct', '{}', NULL, NULL,
      'Budget Mismatch', NULL, NULL, NULL, NULL, NULL, NULL),

    -- HackMyWebsite.io sample leads (NULL missing_headers_count = unscanned)
    ('hmw', 'DemoVibe SaaS App', 1, 'start', 'dev-seed-v4', NULL, NULL,
      NOW() - INTERVAL '1 day', NULL,
      'Alex Founder', 'Founder', 'alex@demovibe.invalid', '+91 90000 00011', '9000000011',
      'https://www.linkedin.com/in/demo-founder-1', 'https://demovibe.invalid', 'demovibe.invalid', NULL, 'Bengaluru',
      'builder_pro_annual', 18000, 'Direct', ARRAY['Cursor', 'Next.js', 'Supabase'], 42, 4,
      NULL, NULL, NULL, NULL, NULL, NULL, NULL),

    ('hmw', 'Unscanned Agency Lead', 1, 'start', 'dev-seed-v4', NULL, NULL,
      NOW() - INTERVAL '2 hours', NULL,
      'Priya Owner', 'Agency Owner', 'priya@agencydemo.invalid', '+91 90000 00012', '9000000012',
      NULL, 'https://agencydemo.invalid', 'agencydemo.invalid', NULL, 'Mumbai',
      'agency_white_label', 59988, 'Direct', ARRAY['WordPress', 'Shopify'], NULL, NULL,
      NULL, NULL, NULL, NULL, NULL, NULL, NULL),

    ('hmw', 'Enterprise DevSec Lead', 6, 'mou_sent', 'dev-seed-v4', 'seed_rep_1', NOW() - INTERVAL '8 days',
      NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 day',
      'Sam CTO', 'CTO', 'sam@entdemo.invalid', '+91 90000 00013', '9000000013',
      NULL, 'https://entdemo.invalid', 'entdemo.invalid', NULL, 'Hyderabad',
      'enterprise_devsecops', 150000, 'Direct', ARRAY['React', 'Vercel'], 71, 2,
      NULL, NOW() - INTERVAL '4 days', NULL, NOW() - INTERVAL '1 day', NULL, NULL, NULL);
END $$;
