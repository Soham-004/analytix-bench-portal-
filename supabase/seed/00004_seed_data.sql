-- ==============================================================================
-- Seed: 00004_seed_data.sql
-- Project: Student Assessment Platform (DataSpace Academy)
-- Description: Realistic pilot seed data for Excel, SQL, Power BI, Python
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Profiles (Deterministic UUIDs for Testing)
-- ------------------------------------------------------------------------------
-- Admin: 11111111-1111-1111-1111-111111111111
-- Trainer: 22222222-2222-2222-2222-222222222222
-- Reviewer: 33333333-3333-3333-3333-333333333333
-- Student 1: 44444444-4444-4444-4444-444444444441
-- Student 2: 44444444-4444-4444-4444-444444444442
-- Student 3: 44444444-4444-4444-4444-444444444443

INSERT INTO profiles (id, display_name, email, role, is_active)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'Admin Vikram Seth', 'admin@dataspace.academy', 'admin', true),
    ('22222222-2222-2222-2222-222222222222', 'Trainer Ananya Rao', 'trainer@dataspace.academy', 'trainer', true),
    ('33333333-3333-3333-3333-333333333333', 'Reviewer Rajesh Kumar', 'reviewer@dataspace.academy', 'reviewer', true),
    ('44444444-4444-4444-4444-444444444441', 'Arjun Sharma', 'arjun.sharma@student.dataspace.academy', 'student', true),
    ('44444444-4444-4444-4444-444444444442', 'Priya Patel', 'priya.patel@student.dataspace.academy', 'student', true),
    ('44444444-4444-4444-4444-444444444443', 'Rohit Verma', 'rohit.verma@student.dataspace.academy', 'student', true)
ON CONFLICT (id) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    role = EXCLUDED.role;

-- ------------------------------------------------------------------------------
-- 2. Cohort & Memberships
-- ------------------------------------------------------------------------------
INSERT INTO cohorts (id, name, description, is_active, created_by)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cohort 2026-Alpha (Data Analytics)', 'Pilot adult learner cohort covering Excel, SQL, Power BI, Python', true, '11111111-1111-1111-1111-111111111111')
ON CONFLICT (id) DO NOTHING;

INSERT INTO cohort_memberships (cohort_id, user_id)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444441'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444442'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444443')
ON CONFLICT (cohort_id, user_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. Question Bank Items across All 4 Domains
-- ------------------------------------------------------------------------------

-- (A) Excel Questions
INSERT INTO questions (id, subject, topic, created_by)
VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', 'excel', 'Lookup Functions', '22222222-2222-2222-2222-222222222222'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0002', 'excel', 'Financial Modeling', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

INSERT INTO question_versions (id, question_id, version_number, type, prompt, options, marks, difficulty, is_published)
VALUES
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0001',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001',
        1,
        'mcq_single',
        'Which Excel formula allows searching to the left of the lookup column without requiring column reordering?',
        '[{"id": "opt_a", "label": "=VLOOKUP(lookup_value, table_array, col_index, FALSE)"}, {"id": "opt_b", "label": "=XLOOKUP(lookup_value, lookup_array, return_array)"}, {"id": "opt_c", "label": "=HLOOKUP(lookup_value, table_array, row_index)"}, {"id": "opt_d", "label": "=CONCATENATE(lookup_value, return_array)"}]'::jsonb,
        5.00,
        'beginner',
        true
    ),
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0002',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0002',
        1,
        'practical_upload',
        'Download the provided quarterly financial model starter file. Build a dynamic dynamic sensitivity summary table using INDEX/MATCH and calculate the projected 3-year IRR. Upload your completed .xlsx workbook.',
        '[]'::jsonb,
        25.00,
        'advanced',
        true
    )
ON CONFLICT (id) DO UPDATE SET is_published = EXCLUDED.is_published;

-- Rubric for Excel Practical
UPDATE question_versions
SET rubric = '[
    {"criterion": "Lookup Structure & Formula Integrity", "max_marks": 10, "levels": [{"level": "Flawless", "marks": 10, "descriptor": "Uses dynamic XLOOKUP or INDEX/MATCH without hardcoded references"}, {"level": "Minor Errors", "marks": 6, "descriptor": "Formulas work but contain brittle ranges"}, {"level": "Incomplete", "marks": 0, "descriptor": "Lookup produces #N/A or formula syntax errors"}]},
    {"criterion": "IRR Calculation & Sensitivity Matrix", "max_marks": 10, "levels": [{"level": "Accurate", "marks": 10, "descriptor": "IRR and 2-variable data table calculate accurately"}, {"level": "Partial", "marks": 5, "descriptor": "IRR correct but sensitivity table static"}, {"level": "Missing", "marks": 0, "descriptor": "No data table constructed"}]},
    {"criterion": "Workbook Formatting & Professionalism", "max_marks": 5, "levels": [{"level": "Professional", "marks": 5, "descriptor": "Proper currency formatting, gridlines, clear labels"}, {"level": "Needs Polish", "marks": 2, "descriptor": "Raw unformatted decimals"}, {"level": "Poor", "marks": 0, "descriptor": "Disorganized layout"}]}
]'::jsonb
WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccc0002';

-- Protected Answer Key for Excel MCQ
INSERT INTO protected_answer_keys (question_version_id, correct_options, solution_notes)
VALUES
    ('cccccccc-cccc-cccc-cccc-cccccccc0001', '["opt_b"]'::jsonb, 'XLOOKUP accepts separate lookup_array and return_array, permitting lookups to the left and right.')
ON CONFLICT (question_version_id) DO NOTHING;

-- (B) SQL Questions
INSERT INTO questions (id, subject, topic, created_by)
VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0003', 'sql', 'Window Functions', '22222222-2222-2222-2222-222222222222'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0004', 'sql', 'Advanced Aggregation & CTEs', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

INSERT INTO question_versions (id, question_id, version_number, type, prompt, options, marks, difficulty, is_published)
VALUES
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0003',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0003',
        1,
        'mcq_single',
        'Which SQL window function assigns ranks to rows within each partition without skipping numbers in the event of ties?',
        '[{"id": "opt_a", "label": "RANK()"}, {"id": "opt_b", "label": "DENSE_RANK()"}, {"id": "opt_c", "label": "ROW_NUMBER()"}, {"id": "opt_d", "label": "NTILE(4)"}]'::jsonb,
        5.00,
        'medium',
        true
    ),
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0004',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0004',
        1,
        'short_answer',
        'Write an ANSI SQL query using a Common Table Expression (CTE) to find the top 2 customers with highest total purchase amounts in each sales region from tables: `customers (id, name, region_id)` and `orders (id, customer_id, order_total)`.',
        '[]'::jsonb,
        15.00,
        'advanced',
        true
    )
ON CONFLICT (id) DO UPDATE SET is_published = EXCLUDED.is_published;

UPDATE question_versions
SET rubric = '[
    {"criterion": "CTE Syntax & Join Correctness", "max_marks": 5, "levels": [{"level": "Correct", "marks": 5, "descriptor": "Valid WITH clause and proper INNER/LEFT JOIN"}, {"level": "Syntax Errors", "marks": 0, "descriptor": "Invalid SQL construct"}]},
    {"criterion": "Window Partition & Ranking", "max_marks": 5, "levels": [{"level": "Correct", "marks": 5, "descriptor": "DENSE_RANK() or RANK() OVER (PARTITION BY region_id ORDER BY total DESC)"}, {"level": "Partial", "marks": 2, "descriptor": "Incorrect partition or order"}]},
    {"criterion": "Final Filter & Output Columns", "max_marks": 5, "levels": [{"level": "Correct", "marks": 5, "descriptor": "WHERE rank <= 2 filtering applied correctly in outer query"}]}
]'::jsonb
WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccc0004';

INSERT INTO protected_answer_keys (question_version_id, correct_options, solution_notes, reference_code_or_query)
VALUES
    ('cccccccc-cccc-cccc-cccc-cccccccc0003', '["opt_b"]'::jsonb, 'DENSE_RANK() does not skip rank values after ties.', NULL),
    ('cccccccc-cccc-cccc-cccc-cccccccc0004', NULL, 'Accept CTE or subquery equivalent ranking top 2 per region.', 'WITH CustomerTotals AS (SELECT c.id, c.name, c.region_id, SUM(o.order_total) AS total_spent, DENSE_RANK() OVER (PARTITION BY c.region_id ORDER BY SUM(o.order_total) DESC) as rnk FROM customers c JOIN orders o ON c.id = o.customer_id GROUP BY c.id, c.name, c.region_id) SELECT * FROM CustomerTotals WHERE rnk <= 2;')
ON CONFLICT (question_version_id) DO NOTHING;

-- (C) Power BI Questions
INSERT INTO questions (id, subject, topic, created_by)
VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0005', 'power_bi', 'Data Modeling & DAX', '22222222-2222-2222-2222-222222222222'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0006', 'power_bi', 'Interactive Dashboard Reporting', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

INSERT INTO question_versions (id, question_id, version_number, type, prompt, options, marks, difficulty, is_published)
VALUES
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0005',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0005',
        1,
        'mcq_single',
        'In DAX, which function modifies or overrides the existing filter context when calculating an expression?',
        '[{"id": "opt_a", "label": "SUMX"}, {"id": "opt_b", "label": "CALCULATE"}, {"id": "opt_c", "label": "RELATED"}, {"id": "opt_d", "label": "EARLIER"}]'::jsonb,
        5.00,
        'beginner',
        true
    ),
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0006',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0006',
        1,
        'practical_upload',
        'Create a Power BI dashboard (.pbix) answering customer retention dynamics. Implement a Star Schema with a dedicated Date dimension table, calculate Month-over-Month Growth % using DAX, and configure interactive cross-filtering. Upload your completed .pbix report.',
        '[]'::jsonb,
        25.00,
        'advanced',
        true
    )
ON CONFLICT (id) DO UPDATE SET is_published = EXCLUDED.is_published;

UPDATE question_versions
SET rubric = '[
    {"criterion": "Data Modeling & Star Schema", "max_marks": 10, "levels": [{"level": "Star Schema", "marks": 10, "descriptor": "Clean 1-to-many single direction relationships with Date table"}, {"level": "Bidirectional/Flat", "marks": 4, "descriptor": "Bi-directional relationships or single flat table"}]},
    {"criterion": "DAX Time Intelligence", "max_marks": 10, "levels": [{"level": "Accurate MoM %", "marks": 10, "descriptor": "Correctly uses CALCULATE, DATEADD/PARALLELPERIOD, DIVIDE"}, {"level": "Partial DAX", "marks": 5, "descriptor": "Calculation fails at boundary periods"}]},
    {"criterion": "Visual Storytelling & Interaction", "max_marks": 5, "levels": [{"level": "Excellent UX", "marks": 5, "descriptor": "Cohesive theme, tooltips, bookmarks, and slicers"}, {"level": "Basic", "marks": 2, "descriptor": "Default charts with overlapping labels"}]}
]'::jsonb
WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccc0006';

INSERT INTO protected_answer_keys (question_version_id, correct_options, solution_notes)
VALUES
    ('cccccccc-cccc-cccc-cccc-cccccccc0005', '["opt_b"]'::jsonb, 'CALCULATE evaluates an expression in a modified filter context.')
ON CONFLICT (question_version_id) DO NOTHING;

-- (D) Python Questions
INSERT INTO questions (id, subject, topic, created_by)
VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0007', 'python', 'Pandas & Data Manipulation', '22222222-2222-2222-2222-222222222222'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0008', 'python', 'Data Cleaning Scripting', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

INSERT INTO question_versions (id, question_id, version_number, type, prompt, options, marks, difficulty, is_published)
VALUES
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0007',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0007',
        1,
        'mcq_single',
        'In Pandas, what is the most efficient and recommended method to handle missing values by filling them with the median of each respective column?',
        '[{"id": "opt_a", "label": "df.fillna(df.median())"}, {"id": "opt_b", "label": "for col in df: df[col] = df[col].replace(np.nan, np.mean)"}, {"id": "opt_c", "label": "df.dropna(how=\"any\")"}, {"id": "opt_d", "label": "df.interpolate(method=\"linear\")"}]'::jsonb,
        5.00,
        'beginner',
        true
    ),
    (
        'cccccccc-cccc-cccc-cccc-cccccccc0008',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0008',
        1,
        'short_answer',
        'Write a Python function `clean_transaction_data(df)` that: 1) strips whitespace from column names, 2) parses column `transaction_date` to datetime, 3) filters out rows where `amount` is negative or null, and 4) returns a dataframe sorted by `transaction_date` ascending.',
        '[]'::jsonb,
        10.00,
        'medium',
        true
    )
ON CONFLICT (id) DO UPDATE SET is_published = EXCLUDED.is_published;

UPDATE question_versions
SET rubric = '[
    {"criterion": "Column Sanitization & Datetime Parsing", "max_marks": 4, "levels": [{"level": "Correct", "marks": 4, "descriptor": "Uses df.columns.str.strip() and pd.to_datetime correctly"}]},
    {"criterion": "Filtering Logic", "max_marks": 3, "levels": [{"level": "Correct", "marks": 3, "descriptor": "Filters df[\"amount\"] > 0 and notna() properly"}]},
    {"criterion": "Sorting & Return", "max_marks": 3, "levels": [{"level": "Correct", "marks": 3, "descriptor": "sort_values(by=\"transaction_date\") and returns clean df"}]}
]'::jsonb
WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccc0008';

INSERT INTO protected_answer_keys (question_version_id, correct_options, solution_notes, reference_code_or_query)
VALUES
    ('cccccccc-cccc-cccc-cccc-cccccccc0007', '["opt_a"]'::jsonb, 'df.fillna(df.median(numeric_only=True)) performs vectorized imputation.', NULL),
    ('cccccccc-cccc-cccc-cccc-cccccccc0008', NULL, 'Accept clean pandas chaining or standard sequential DataFrame statements.', 'def clean_transaction_data(df):
    df.columns = df.columns.str.strip()
    df["transaction_date"] = pd.to_datetime(df["transaction_date"])
    df = df[df["amount"].notna() & (df["amount"] > 0)]
    return df.sort_values(by="transaction_date")')
ON CONFLICT (question_version_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 4. Assessment Blueprint (100 Marks / 120 Minutes)
-- ------------------------------------------------------------------------------
INSERT INTO assessments (id, title, subject, created_by)
VALUES
    ('dddddddd-dddd-dddd-dddd-dddddddd0001', 'Data Analytics Full Domain Assessment (Excel, SQL, Power BI, Python)', 'excel', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

INSERT INTO assessment_versions (id, assessment_id, version_number, duration_minutes, total_marks, pass_percentage, practical_minimum_percentage, instructions, requires_camera, is_published, published_at)
VALUES
    (
        'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001',
        'dddddddd-dddd-dddd-dddd-dddddddd0001',
        1,
        120,
        100.00,
        60.00,
        50.00,
        'Welcome to the Data Analytics Comprehensive Assessment. This examination consists of 4 objective MCQs (20 marks), 2 short answer questions (25 marks), and 2 practical submissions (50 marks). Camera monitoring will be active to confirm your continuous presence. You have 120 minutes. Server-authoritative autosave is active.',
        true,
        true,
        timezone('utc', now())
    )
ON CONFLICT (id) DO UPDATE SET is_published = EXCLUDED.is_published;

-- Link 8 questions to Assessment Version (Total: 5 + 25 + 5 + 15 + 5 + 25 + 5 + 15 = 100 Marks)
INSERT INTO assessment_questions (assessment_version_id, question_version_id, display_order, marks_allocated)
VALUES
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0001', 1, 5.00),  -- Excel MCQ
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0002', 2, 25.00), -- Excel Practical
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0003', 3, 5.00),  -- SQL MCQ
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0004', 4, 15.00), -- SQL Short Answer
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0005', 5, 5.00),  -- Power BI MCQ
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0006', 6, 25.00), -- Power BI Practical
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0007', 7, 5.00),  -- Python MCQ
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'cccccccc-cccc-cccc-cccc-cccccccc0008', 8, 15.00)  -- Python Short Answer
ON CONFLICT (assessment_version_id, question_version_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 5. Active Assignment for Cohort 2026-Alpha
-- ------------------------------------------------------------------------------
INSERT INTO assignments (id, assessment_version_id, cohort_id, window_start, window_end, attempt_limit, created_by)
VALUES
    (
        'ffffffff-ffff-ffff-ffff-ffffffff0001',
        'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        timezone('utc', now() - INTERVAL '1 day'),
        timezone('utc', now() + INTERVAL '14 days'),
        1,
        '11111111-1111-1111-1111-111111111111'
    )
ON CONFLICT (id) DO NOTHING;
