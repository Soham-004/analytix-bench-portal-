// ==============================================================================
// Industry-Ready Data Analytics Course Curriculum
// Zero-to-Job-Ready Training Manual (Excel, SQL, Power BI, Python, Statistics)
// ==============================================================================

export interface CourseModuleItem {
  id: string;
  sectionNumber: number;
  moduleNumber: string;
  title: string;
  duration: string;
  summary: string;
  subTopics: string[];
  coreConcepts: string;
  codeSnippet?: string;
  practiceProblem?: {
    question: string;
    solution: string;
  };
}

export interface CourseSectionGroup {
  id: string;
  sectionNumber: number;
  title: string;
  priority: string;
  duration: string;
  deliverable: string;
  description: string;
  modules: CourseModuleItem[];
}

export const DATA_ANALYTICS_CURRICULUM_SECTIONS: CourseSectionGroup[] = [
  // ----------------------------------------------------------------------------
  // SECTION 1: MICROSOFT EXCEL — BEGINNER TO ADVANCED
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-1-excel',
    sectionNumber: 1,
    title: 'Section 1: Microsoft Excel — Beginner to Advanced',
    priority: 'High',
    duration: '3–4 Weeks',
    deliverable: 'Interactive Sales Dashboard',
    description: 'Master spreadsheets, clean 10,000+ rows, write dynamic formulas, build PivotTables, automate with Power Query, and build interactive KPI dashboards.',
    modules: [
      {
        id: 'da-mod-1-1',
        sectionNumber: 1,
        moduleNumber: 'Module 1.1',
        title: 'Excel Fundamentals & Workspace',
        duration: '4-5 Hours',
        summary: 'Excel interface, workbooks, worksheets, data types, formatting, Freeze Panes, and Flash Fill.',
        subTopics: [
          'Excel interface, workbook vs worksheet, rows, columns, cells, and ranges',
          'Data types: text, number, date, currency',
          'Entering, editing, and deleting data; Copy, Paste, Paste Special (Ctrl+Alt+V)',
          'Autofill and Flash Fill (Ctrl+E)',
          'Cell formatting (number, percentage, currency, date)',
          'Freeze Panes (View -> Freeze Panes -> Freeze Top Row)',
          'Find and Replace, borders, autofit, and worksheet management',
        ],
        coreConcepts: 'A workbook is the Excel file (.xlsx); worksheets are the tabs inside it. Every cell holds either a raw value or a formula starting with =. A range (B2:B50) is a rectangular block. Setting the right data type is critical because Excel cannot sum numbers stored as text and cannot group text dates by month. Formatting only changes how a value looks—not its underlying value.',
        codeSnippet: `A2 = 1250 (Sales)   B2 = 0.18 (Tax Rate)
Formula in C2: =A2*(1+B2)  --> Result: 1475
Format A2 and C2 as Currency (₹1,250 and ₹1,475); format B2 as Percentage (18%).

-- Paste Special (Ctrl+Alt+V): Paste Values to strip formulas and keep raw numbers.
-- Freeze Panes: View -> Freeze Panes -> Freeze Top Row keeps headers visible.
-- Flash Fill (Ctrl+E): Type one example of a pattern and press Ctrl+E.`,
        practiceProblem: {
          question: 'You receive a sales CSV where dates are stored as text ("05-03-2026") and prices contain currency symbols ("₹1,200"). What do you inspect and fix before summing sales?',
          solution: 'Always save a raw backup copy first. Confirm date order (DD-MM vs MM-DD). Convert text dates to true Excel dates (via Text to Columns or DATEVALUE), strip non-numeric symbols safely using Find & Replace or SUBSTITUTE, convert text numbers to numeric, and check for blank cells before running SUM.',
        },
      },
      {
        id: 'da-mod-1-2',
        sectionNumber: 1,
        moduleNumber: 'Module 1.2',
        title: 'Essential Excel Functions',
        duration: '6-8 Hours',
        summary: 'Mathematical, logical, text, date/time, and lookup functions (XLOOKUP, INDEX-MATCH).',
        subTopics: [
          'Mathematical & Counting: SUM, AVERAGE, MIN, MAX, ROUND, ABS, COUNT, COUNTA, COUNTBLANK',
          'Logical & Conditional: IF, IFS, AND, OR, NOT, SUMIF, SUMIFS, COUNTIF, COUNTIFS, AVERAGEIFS',
          'Text Functions: LEFT, RIGHT, MID, LEN, TRIM, UPPER, LOWER, PROPER, FIND, SEARCH, SUBSTITUTE, REPLACE, TEXTJOIN',
          'Date/Time: TODAY, NOW, DAY, MONTH, YEAR, EOMONTH, DATEDIF',
          'Lookup Functions: VLOOKUP, HLOOKUP, XLOOKUP, INDEX, MATCH',
        ],
        coreConcepts: 'Analysts combine functions to clean text, flag business rules, aggregate by condition, and join tables. Always use the plural -IFS functions (SUMIFS, COUNTIFS, AVERAGEIFS) even for one condition—their argument order is consistent (sum range first) and easily scales when adding more filters.',
        codeSnippet: `-- Mathematical & Conditional Aggregation
=SUM(E2:E100)                     -- Total sales
=ROUND(AVERAGE(E2:E100), 2)        -- Average rounded to 2 decimals
=COUNT(B2:B100)                   -- Counts numeric cells only
=COUNTA(B2:B100)                  -- Counts all non-empty cells
=COUNTBLANK(B2:B100)              -- Counts empty cells (data quality check)
=IFS(E2>=10000,"Gold", E2>=5000,"Silver", TRUE,"Bronze")
=SUMIFS(E2:E100, C2:C100,"East", F2:F100,"Jan")

-- Modern Lookups (Always use exact match 0/FALSE for IDs)
=XLOOKUP(E2, A2:A100, B2:B100, "Not found")
=INDEX(B2:B100, MATCH(E2, A2:A100, 0))`,
        practiceProblem: {
          question: '1) A CustomerID column has 950 numeric IDs, 20 text IDs, and 30 blanks. What do COUNT, COUNTA, and COUNTBLANK return? 2) An order is "Urgent" only when ActualDays > PromisedDays and OrderValue > 8000. Write the formula.',
          solution: '1) COUNT=950, COUNTA=970, COUNTBLANK=30. The gap between COUNTA and COUNT (20) immediately alerts you to mixed data types that must be standardized. 2) =IF(AND(ActualDays>PromisedDays, OrderValue>8000), "Urgent", "Normal").',
        },
      },
      {
        id: 'da-mod-1-3',
        sectionNumber: 1,
        moduleNumber: 'Module 1.3',
        title: 'Data Cleaning and Preparation',
        duration: '5-6 Hours',
        summary: 'Deduplication, handling nulls, Text to Columns, Data Validation, and structured Excel Tables (Ctrl+T).',
        subTopics: [
          'Identify and remove duplicates without losing transaction items',
          'Handle blank cells and missing values',
          'Correct inconsistent entries, spelling, spaces (TRIM), and date formats',
          'Split data using Text to Columns and Flash Fill',
          'Data validation and dropdown lists (Data -> Data Validation -> List)',
          'Structure raw data as Excel Tables (Ctrl+T)',
          'Sort, filter, and conditional formatting for quality audits',
        ],
        coreConcepts: 'Cleaning means making values consistent without destroying legitimate business records. Before clicking Remove Duplicates, define the row grain (what one row represents). In an Orders table, one order can have multiple products, so OrderID repeats legitimately. The unique key is the composite pair OrderID + ProductID.',
        codeSnippet: `-- Excel Tables (Ctrl+T):
Always convert raw ranges to Tables. Tables automatically expand formulas,
carry structured column names, and keep PivotTables updated on refresh.

-- Data Validation:
Data -> Data Validation -> List restricts future entries (e.g., East, West, North, South)
so typos never enter the sheet.`,
        practiceProblem: {
          question: 'A 2,000-row order file has repeated OrderIDs and 15 blank CustomerIDs. What is the safe cleaning workflow?',
          solution: 'Retain the original raw file as backup. Check whether repeated OrderIDs represent multiple product lines; deduplicate only on OrderID + ProductID. Trace the 15 blank CustomerIDs (e.g., guest checkouts vs system errors) and document any exclusions rather than silently deleting rows.',
        },
      },
      {
        id: 'da-mod-1-4',
        sectionNumber: 1,
        moduleNumber: 'Module 1.4',
        title: 'Advanced Excel for Data Analysts',
        duration: '6-8 Hours',
        summary: 'PivotTables, PivotCharts, Slicers, What-If Analysis, Goal Seek, and Dynamic Arrays (FILTER, SORT, UNIQUE).',
        subTopics: [
          'PivotTables: grouping, aggregation, rows, columns, and values',
          'PivotCharts, Slicers, and Timelines',
          'Calculated Fields and GETPIVOTDATA',
          'What-If Analysis: Goal Seek, Data Tables, Scenario Manager',
          'Dynamic Arrays (Excel 365): FILTER, SORT, SORTBY, UNIQUE, SEQUENCE',
          'Cell referencing: absolute ($B$1), mixed ($A1, A$1), relative',
          'Interactive executive KPI dashboard layout',
        ],
        coreConcepts: 'PivotTables summarize 100,000 rows in seconds without writing a single formula. Put categories in Rows, time or segments in Columns, and numeric metrics in Values. Add Slicers (buttons for Region/Category) and Timelines (date sliders) to turn static tables into interactive reports.',
        codeSnippet: `-- Dynamic Arrays
=FILTER(A2:E100, C2:C100="East")    -- Returns all East region rows
=SORT(A2:E100, 5, -1)               -- Sorts by column 5 descending
=UNIQUE(C2:C100)                    -- Lists distinct regions/cities
=SEQUENCE(12)                       -- Generates numbers 1 to 12

-- Goal Seek: Data -> What-If Analysis -> Goal Seek to find input hitting target KPI.`,
        practiceProblem: {
          question: 'Management wants monthly sales by category with an interactive Region filter, plus a dashboard showing Sales, Profit, Orders, and AOV.',
          solution: 'Build a PivotTable with Rows = OrderDate (grouped by Years and Months), Columns = Category, Values = Sum of Sales, and attach a Region Slicer. For the dashboard, create KPI cards at the top, a monthly trend line chart, and category/region bar charts, then reconcile every KPI total back to the source table.',
        },
      },
      {
        id: 'da-mod-1-5',
        sectionNumber: 1,
        moduleNumber: 'Module 1.5',
        title: 'Power Query and Data Modelling',
        duration: '6-8 Hours',
        summary: 'Automating ETL recipes, Append vs Merge, Unpivot Columns, and Power Pivot Data Models.',
        subTopics: [
          'Import data from Excel, CSV files, and folders',
          'Clean and transform in Power Query (Data -> Get Data)',
          'Remove duplicates/nulls, split, merge, and enforce data types',
          'Append Queries vs Merge Queries',
          'Pivot and Unpivot wide columns into tall normalized rows',
          'Introduction to Power Pivot and Data Model relationships (1:*)',
        ],
        coreConcepts: 'If you clean the same monthly CSV report every week by hand, you are wasting hours. Power Query records every cleaning step as a repeatable recipe. Next month, drop the new file in the folder and click Refresh All. Append stacks rows from tables with the same schema. Merge joins columns from another table using a matching key.',
        codeSnippet: `-- Append vs. Merge:
Append: Stacks rows (Jan + Feb + Mar sales).
Merge: Joins columns from another table using a key (like XLOOKUP or SQL JOIN).

-- Unpivot Columns:
Converts wide monthly columns (Jan, Feb, Mar...) into two clean columns:
Month and Sales — essential before building PivotTables or Power BI models.`,
        practiceProblem: {
          question: 'You have 12 monthly CSV files, but July\'s file has a column named Cust_ID instead of CustomerID. What happens if you Append without fixing it?',
          solution: 'Power Query will create two separate columns (CustomerID and Cust_ID) with nulls in each! Standardize column names and data types in each query before appending, then reconcile total row counts against the source files.',
        },
      },
    ],
  },

  // ----------------------------------------------------------------------------
  // SECTION 2: SQL — DATABASE MANAGEMENT & DATA EXTRACTION
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-2-sql',
    sectionNumber: 2,
    title: 'Section 2: SQL — Database Management & Data Extraction',
    priority: 'Critical',
    duration: '4–5 Weeks',
    deliverable: 'SQL Business Analysis & Database Queries',
    description: 'Retrieve, filter, join, aggregate, and analyze data directly from relational databases (MySQL 8+) using clean, optimized queries.',
    modules: [
      {
        id: 'da-mod-2-1',
        sectionNumber: 2,
        moduleNumber: 'Module 2.1',
        title: 'Database Fundamentals & RDBMS',
        duration: '4-5 Hours',
        summary: 'DBMS vs RDBMS, primary/foreign/composite keys, normalization, ER diagrams, MySQL Workbench setup.',
        subTopics: [
          'Database, DBMS, and RDBMS architectures',
          'Tables, rows, and columns; Primary, Foreign, Candidate, and Composite Keys',
          '1:1, 1:Many, and Many:Many table relationships',
          'Database Normalization (1NF, 2NF, 3NF) and ER diagrams',
          'MySQL 8+ and MySQL Workbench installation; CREATE and USE database',
        ],
        coreConcepts: 'A Relational Database Management System (RDBMS) like MySQL stores data in structured tables linked by keys. Normalization organizes tables so facts are not repeated unnecessarily, preventing update errors. Primary Keys uniquely identify every row. Foreign Keys link child rows to parent rows.',
        codeSnippet: `CREATE DATABASE retail_analytics;
USE retail_analytics;

CREATE TABLE customers (
  customer_id INT PRIMARY KEY,
  segment VARCHAR(30),
  city VARCHAR(50)
);

CREATE TABLE orders (
  order_id INT PRIMARY KEY,
  order_date DATE,
  customer_id INT,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);`,
      },
      {
        id: 'da-mod-2-2',
        sectionNumber: 2,
        moduleNumber: 'Module 2.2',
        title: 'Basic SQL Queries and Filtering',
        duration: '5-6 Hours',
        summary: 'SELECT, DISTINCT, WHERE, ORDER BY, LIMIT, OFFSET, wildcards, and NULL checks.',
        subTopics: [
          'SQL syntax and clause execution order',
          'SELECT, DISTINCT, FROM, WHERE, ORDER BY, LIMIT, OFFSET',
          'Aliases using AS for columns and tables',
          'Comparison and logical operators: AND, OR, NOT, BETWEEN, IN, LIKE',
          'Handling missing values: IS NULL and IS NOT NULL',
        ],
        coreConcepts: 'SQL writes clauses in one order (SELECT -> FROM -> WHERE -> ORDER BY -> LIMIT), but executes FROM and WHERE before SELECT. Always test missing values with IS NULL or IS NOT NULL — never = NULL, because in SQL unknown equals unknown evaluates to unknown, not true.',
        codeSnippet: `SELECT DISTINCT city
FROM customers
WHERE city IS NOT NULL
  AND (city LIKE 'K%' OR city LIKE 'P%')
ORDER BY city ASC
LIMIT 10 OFFSET 0;`,
        practiceProblem: {
          question: 'Find all orders from 2026 in East or West regions with quantity between 5 and 20, sorted by highest unit price first, showing only top 5 rows.',
          solution: "SELECT * FROM orders WHERE order_date >= '2026-01-01' AND region IN ('East', 'West') AND quantity BETWEEN 5 AND 20 ORDER BY unit_price DESC LIMIT 5; Note that BETWEEN is inclusive of both 5 and 20.",
        },
      },
      {
        id: 'da-mod-2-3',
        sectionNumber: 2,
        moduleNumber: 'Module 2.3',
        title: 'SQL Functions & Data Transformation',
        duration: '5-6 Hours',
        summary: 'Scalar vs aggregate functions, string, numeric, date formatting, and CASE WHEN logic.',
        subTopics: [
          'Aggregate Functions: SUM, AVG, COUNT, MIN, MAX',
          'String Functions: CONCAT, UPPER, LOWER, LENGTH, TRIM, SUBSTRING',
          'Numeric Functions: ROUND, CEIL, FLOOR, ABS, MOD',
          'Date Functions: CURDATE, NOW, YEAR, MONTH, DAY, DATE_FORMAT, DATEDIFF',
          'Conditional Functions: CASE WHEN, IF, IFNULL, COALESCE',
          'Data Type Conversion: CAST, CONVERT',
        ],
        coreConcepts: 'Scalar functions transform one row at a time, while aggregate functions collapse many rows into one summary number. COUNT(*) counts all rows including NULLs, whereas COUNT(col) ignores NULLs. COALESCE(a, b, 0) returns the first non-NULL value.',
        codeSnippet: `SELECT 
  order_id,
  DATE_FORMAT(order_date, '%Y-%m') AS order_month,
  UPPER(TRIM(region)) AS region_clean,
  ROUND(quantity * unit_price, 2) AS line_sales,
  CASE 
    WHEN quantity >= 10 THEN 'Bulk'
    ELSE 'Regular'
  END AS order_type
FROM orders;`,
      },
      {
        id: 'da-mod-2-4',
        sectionNumber: 2,
        moduleNumber: 'Module 2.4',
        title: 'Grouping and Aggregation',
        duration: '6-7 Hours',
        summary: 'GROUP BY, HAVING vs WHERE, multi-column grouping, and conditional aggregation.',
        subTopics: [
          'GROUP BY and HAVING clauses',
          'Differences between WHERE (row filter) and HAVING (group filter)',
          'Multi-column grouping and aggregation',
          'Conditional aggregation using CASE WHEN inside SUM() / COUNT()',
          'Grouping by temporal intervals (month, quarter, year)',
          'Calculating proportions and percentages of total',
        ],
        coreConcepts: 'WHERE filters individual rows before grouping; HAVING filters aggregated groups after GROUP BY. Putting CASE WHEN inside SUM() lets you calculate multiple segment metrics in a single table scan without running separate queries.',
        codeSnippet: `SELECT 
  region,
  COUNT(DISTINCT order_id) AS total_orders,
  SUM(quantity * unit_price) AS revenue,
  SUM(CASE WHEN quantity >= 5 THEN 1 ELSE 0 END) AS bulk_lines
FROM orders
WHERE order_date >= '2026-01-01'
GROUP BY region
HAVING SUM(quantity * unit_price) > 50000
ORDER BY revenue DESC;`,
      },
      {
        id: 'da-mod-2-5',
        sectionNumber: 2,
        moduleNumber: 'Module 2.5',
        title: 'Joins and Set Operations',
        duration: '7-8 Hours',
        summary: 'INNER, LEFT, RIGHT, CROSS, and SELF JOIN; UNION vs UNION ALL; join cardinality.',
        subTopics: [
          'Relational joins: INNER JOIN, LEFT JOIN, RIGHT JOIN, CROSS JOIN, SELF JOIN',
          'Joining 3+ tables with multiple conditions',
          'Identifying unmatched records and handling nulls after outer joins',
          'Set operations: UNION vs UNION ALL',
          'Join cardinality and preventing duplicate row multiplication',
        ],
        coreConcepts: 'JOIN adds columns horizontally by matching keys. UNION stacks rows vertically from queries with identical schemas. Always check join cardinality: if a lookup table has duplicate keys, joining it will multiply fact rows and artificially inflate revenue totals.',
        codeSnippet: `-- Multi-Table Join
SELECT o.order_id, c.city, p.category, (o.quantity * o.unit_price) AS revenue
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id
INNER JOIN products p ON o.product_id = p.product_id;

-- Find customers who never ordered
SELECT c.customer_id, c.city
FROM customers c
LEFT JOIN orders o ON c.customer_id = o.customer_id
WHERE o.order_id IS NULL;`,
      },
      {
        id: 'da-mod-2-6',
        sectionNumber: 2,
        moduleNumber: 'Module 2.6',
        title: 'Subqueries and Common Table Expressions (CTEs)',
        duration: '6-7 Hours',
        summary: 'Correlated subqueries, EXISTS, and modern readable CTEs (WITH ... AS).',
        subTopics: [
          'Single-row, multiple-row, nested, and correlated subqueries',
          'EXISTS and NOT EXISTS operators',
          'Common Table Expressions (CTEs) using WITH',
          'Multiple chained CTEs',
          'CTE vs Subquery readability and query plan comparison',
        ],
        coreConcepts: 'A CTE (WITH name AS (...)) breaks a complex multi-step query into readable, named building blocks. Prefer NOT EXISTS over NOT IN when checking for missing records, because if the subquery returns even one NULL, NOT IN returns zero rows.',
        codeSnippet: `WITH customer_sales AS (
  SELECT customer_id, SUM(quantity * unit_price) AS revenue
  FROM orders
  GROUP BY customer_id
)
SELECT customer_id, revenue
FROM customer_sales
WHERE revenue > (SELECT AVG(revenue) FROM customer_sales);`,
      },
      {
        id: 'da-mod-2-7',
        sectionNumber: 2,
        moduleNumber: 'Module 2.7',
        title: 'Window Functions for Advanced Analytics',
        duration: '7-8 Hours',
        summary: 'OVER, PARTITION BY, ROW_NUMBER, RANK, DENSE_RANK, LAG, LEAD, and running totals.',
        subTopics: [
          'OVER(), PARTITION BY, and ORDER BY clauses',
          'Ranking functions: ROW_NUMBER(), RANK(), DENSE_RANK(), NTILE()',
          'Offset functions: LAG(), LEAD(), FIRST_VALUE(), LAST_VALUE()',
          'Cumulative running totals and moving averages',
          'Month-over-Month (MoM) growth calculations',
        ],
        coreConcepts: 'Unlike GROUP BY, window functions calculate across related rows without collapsing them. Every row stays in the output. ROW_NUMBER assigns unique sequential integers. DENSE_RANK leaves no gaps after ties. LAG reads the previous row for MoM trends.',
        codeSnippet: `-- Month-over-month sales & running total
WITH monthly AS (
  SELECT DATE_FORMAT(order_date, '%Y-%m') AS yr_mo, SUM(quantity * unit_price) AS rev
  FROM orders
  GROUP BY DATE_FORMAT(order_date, '%Y-%m')
)
SELECT 
  yr_mo, rev,
  LAG(rev) OVER (ORDER BY yr_mo) AS prev_month_rev,
  SUM(rev) OVER (ORDER BY yr_mo) AS running_total_rev
FROM monthly;`,
      },
      {
        id: 'da-mod-2-8',
        sectionNumber: 2,
        moduleNumber: 'Module 2.8',
        title: 'Advanced SQL, Optimization & Warehousing',
        duration: '5-6 Hours',
        summary: 'Views, indexing, EXPLAIN execution plans, ACID transactions, and ETL vs ELT.',
        subTopics: [
          'Views, temporary tables, and stored procedures',
          'Indexes, EXPLAIN execution plans, and query optimization',
          'Transactions and ACID fundamentals (Atomicity, Consistency, Isolation, Durability)',
          'Handling large datasets and composite indexes',
          'Introduction to modern data warehousing (Snowflake, BigQuery) and ETL vs ELT',
        ],
        coreConcepts: 'A View saves a query definition for reuse without duplicating data. An Index speeds up WHERE and JOIN lookups at the cost of slower writes. Run EXPLAIN before your query to inspect whether MySQL scans the whole table or uses an index.',
        codeSnippet: `-- Query Execution Plan Inspection
EXPLAIN SELECT * FROM orders WHERE customer_id = 1042 AND order_date >= '2026-01-01';

-- Create composite index to optimize lookup
CREATE INDEX idx_cust_date ON orders(customer_id, order_date);`,
      },
    ],
  },

  // ----------------------------------------------------------------------------
  // SECTION 3: MICROSOFT POWER BI — BI & VISUALIZATION
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-3-powerbi',
    sectionNumber: 3,
    title: 'Section 3: Microsoft Power BI — BI & Visualization',
    priority: 'High',
    duration: '4–5 Weeks',
    deliverable: 'Published Star-Schema Dashboard with RLS',
    description: 'Connect data, model Star Schemas, write DAX measures, design clear visuals, and publish executive dashboards to Power BI Service.',
    modules: [
      {
        id: 'da-mod-3-1',
        sectionNumber: 3,
        moduleNumber: 'Module 3.1',
        title: 'Power BI Fundamentals & Architecture',
        duration: '4-5 Hours',
        summary: 'Power BI Desktop vs Service, reports vs dashboards, Import mode vs DirectQuery.',
        subTopics: [
          'Business Intelligence lifecycle and Power BI ecosystem',
          'Power BI Desktop vs Power BI Service',
          'Reports, dashboards, and semantic models',
          'Import mode (in-memory VertiPaq engine) vs DirectQuery',
          'Connecting to Excel, CSV, and SQL database sources',
        ],
        coreConcepts: 'You build data models and multi-page Reports in Power BI Desktop (free Windows app), then publish them to Power BI Service (cloud) for sharing, scheduled refresh, and pinning KPIs onto single-screen Dashboards. Import mode provides maximum DAX performance.',
      },
      {
        id: 'da-mod-3-2',
        sectionNumber: 3,
        moduleNumber: 'Module 3.2',
        title: 'Power Query Editor in Power BI',
        duration: '5-6 Hours',
        summary: 'Data profiling, cleaning, M-language transformations, Append vs Merge, and Unpivot.',
        subTopics: [
          'Data profiling: Column Quality, Column Distribution, Column Profile',
          'Replacing values, handling nulls, and enforcing strict data types',
          'Append Queries vs Merge Queries in Power BI',
          'Unpivot wide columns into tall normalized fact tables',
          'Query dependencies and parameter-driven refresh',
        ],
        coreConcepts: 'Clean data upstream in Power Query before it enters your model: set data types last, remove unused columns to shrink model size, and unpivot wide month columns into tall rows.',
      },
      {
        id: 'da-mod-3-3',
        sectionNumber: 3,
        moduleNumber: 'Module 3.3',
        title: 'Data Modelling & Star Schema Design',
        duration: '6-7 Hours',
        summary: 'Fact and Dimension tables, Star vs Snowflake schemas, 1:* relationships, and DimDate table.',
        subTopics: [
          'Fact tables (FactSales) vs Dimension tables (DimProduct, DimCustomer)',
          'Star Schema architecture vs Snowflake Schema',
          '1:Many relationships and single-direction filtering flow',
          'Creating a continuous dedicated Date table (DimDate) for Time Intelligence',
          'Role-playing dimensions and model optimization',
        ],
        coreConcepts: 'Never load one giant flat 50-column table into Power BI. Build a Star Schema: Fact table at the center with transactions, Dimension tables at the points with descriptive attributes filtering down with 1:* single-direction relationships.',
      },
      {
        id: 'da-mod-3-4',
        sectionNumber: 3,
        moduleNumber: 'Module 3.4',
        title: 'DAX — Data Analysis Expressions',
        duration: '8-10 Hours',
        summary: 'Row context, filter context, CALCULATE, SUMX, Time Intelligence, and ranking.',
        subTopics: [
          'Calculated Columns vs Measures: row context vs filter context',
          'Core aggregation: SUM, AVERAGE, DISTINCTCOUNT',
          'Context modifier: CALCULATE(), FILTER(), ALL(), ALLEXCEPT()',
          'Iterator functions: SUMX(), AVERAGEX()',
          'Time Intelligence: TOTALYTD(), SAMEPERIODLASTYEAR(), DATEADD()',
          'Ranking and KPI measures: RANKX(), DIVIDE()',
        ],
        coreConcepts: 'A Calculated Column runs row-by-row when data refreshes and consumes RAM. A Measure runs dynamically at query time based on active slicers and visuals. CALCULATE() is the superpower of DAX—it modifies the filter context before evaluating a measure.',
        codeSnippet: `-- Core DAX Measures
Total Sales = SUMX(FactSales, FactSales[Quantity] * FactSales[UnitPrice])
Total Orders = DISTINCTCOUNT(FactSales[OrderID])
AOV = DIVIDE([Total Sales], [Total Orders], 0)

-- Modifying Filter Context
East Sales = CALCULATE([Total Sales], DimRegion[Region] = "East")
Region Share % = DIVIDE([Total Sales], CALCULATE([Total Sales], ALL(DimRegion)))

-- Time Intelligence
Sales YTD = TOTALYTD([Total Sales], DimDate[Date])
Sales LY = CALCULATE([Total Sales], SAMEPERIODLASTYEAR(DimDate[Date]))
YoY Growth % = DIVIDE([Total Sales] - [Sales LY], [Sales LY])`,
      },
      {
        id: 'da-mod-3-5',
        sectionNumber: 3,
        moduleNumber: 'Module 3.5',
        title: 'Data Visualization & Report Design',
        duration: '6-7 Hours',
        summary: 'Choosing the right visual, KPI cards, waterfall bridges, drillthrough, bookmarks, and themes.',
        subTopics: [
          'Chart selection matrix: Line/Area (trends), Bar/Column (comparisons), Waterfall (profit bridge), Scatter (relationships)',
          'Headline KPI cards and matrix views',
          'Interactive elements: Slicers, drill-down/up, tooltips, bookmarks, and page navigation',
          'Report design standards and accessible corporate themes',
        ],
        coreConcepts: 'Follow the inverted pyramid rule: KPI Summary Cards at the top, Trend and Comparison Charts in the middle, and Detailed Drillthrough Tables at the bottom.',
      },
      {
        id: 'da-mod-3-6',
        sectionNumber: 3,
        moduleNumber: 'Module 3.6',
        title: 'Dashboard Development & Publishing',
        duration: '5-6 Hours',
        summary: 'Publishing to Service, workspaces, on-premises gateways, Row-Level Security (RLS), and Performance Analyzer.',
        subTopics: [
          'Publishing reports to Power BI Service Workspaces',
          'Scheduled refresh configuration and On-Premises Data Gateways',
          'Row-Level Security (RLS) setup and validation via View As Role',
          'Performance Analyzer to optimize slow DAX measures and visuals',
          'Exporting, sharing, and mobile layout design',
        ],
        coreConcepts: 'Configure Row-Level Security so regional managers only see their assigned territory data. Use Performance Analyzer to spot inefficient DAX and heavy card visuals.',
      },
    ],
  },

  // ----------------------------------------------------------------------------
  // SECTION 4: PYTHON — DATA ANALYSIS & AUTOMATION
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-4-python',
    sectionNumber: 4,
    title: 'Section 4: Python — Data Analysis & Automation',
    priority: 'High',
    duration: '5–6 Weeks',
    deliverable: 'Python Exploratory Data Analysis (EDA) Project',
    description: 'Clean and merge datasets with Pandas, run vectorized computations with NumPy, plot insights with Matplotlib/Seaborn, and automate ETL tasks.',
    modules: [
      {
        id: 'da-mod-4-1',
        sectionNumber: 4,
        moduleNumber: 'Module 4.1',
        title: 'Python Fundamentals for Analytics',
        duration: '5-6 Hours',
        summary: 'Jupyter Notebooks, variables, data types, operators, loops, and list/dict comprehensions.',
        subTopics: [
          'Python environment: Jupyter Notebooks, Anaconda, Google Colab',
          'Data types (int, float, str, bool), type conversions, and operators',
          'Control flow: if/elif/else conditions',
          'Loops: for and while loops, break and continue',
          'Data structures: lists, tuples, sets, dictionaries, and comprehensions',
        ],
        coreConcepts: 'Focus on Python for Analytics (Pandas, NumPy, Matplotlib/Seaborn) rather than web development. Lists are ordered and mutable; sets enforce unique values; dictionaries map key-value pairs.',
        codeSnippet: `price = 250
quantity = 4
revenue = price * quantity
segment = "high value" if revenue >= 500 else "standard"

regions = ["East", "West", "North", "East"]
unique_regions = sorted(list(set(regions)))
codes = {r: i + 1 for i, r in enumerate(unique_regions)}`,
      },
      {
        id: 'da-mod-4-2',
        sectionNumber: 4,
        moduleNumber: 'Module 4.2',
        title: 'Functions, Error Handling & File I/O',
        duration: '5-6 Hours',
        summary: 'Custom functions (def), lambda, try/except blocks, with open() file handling.',
        subTopics: [
          'Defining reusable functions with def, arguments, and return values',
          'Lambda expressions and built-in functions (map, filter)',
          'Exception handling: try, except, finally blocks',
          'File handling: safe reading and writing with open() context managers',
          'Basic modular code design and packaging',
        ],
        coreConcepts: 'Never let scripts crash on bad data: use try/except blocks. Always use with open() so system file handles close automatically even if errors occur.',
        codeSnippet: `def calc_margin(sales, cost=0):
    if sales == 0:
        return 0.0
    return (sales - cost) / sales

try:
    margin = calc_margin(10000, 6000) # 0.40 (40%)
except TypeError as e:
    print(f"Invalid input type: {e}")`,
      },
      {
        id: 'da-mod-4-3',
        sectionNumber: 4,
        moduleNumber: 'Module 4.3',
        title: 'NumPy for Vectorized Computing',
        duration: '5-6 Hours',
        summary: 'NumPy arrays, vectorization, broadcasting, indexing, and statistical operations.',
        subTopics: [
          'NumPy arrays vs Python lists: memory and performance advantages',
          'Array creation, shapes, reshaping, and indexing/slicing',
          'Vectorization and broadcasting across arrays without loops',
          'Boolean masking and array filtering',
          'Handling missing values (np.nan)',
        ],
        coreConcepts: 'NumPy arrays process numerical operations 10-100x faster than standard Python loops by running vectorized C-level routines and broadcasting operations across all elements.',
        codeSnippet: `import numpy as np

sales = np.array([120, 150, 90, 180])
print(sales.mean(), sales.sum())     # 135.0, 540
high_sales = sales[sales > 120]      # array([150, 180])
with_tax = sales * 1.18              # Broadcasting 18% tax across all elements`,
      },
      {
        id: 'da-mod-4-4',
        sectionNumber: 4,
        moduleNumber: 'Module 4.4',
        title: 'Pandas — Inspection, Cleaning & Manipulation',
        duration: '8-10 Hours',
        summary: 'Series, DataFrames, read_csv, loc/iloc, drop_duplicates, merge, and groupby.',
        subTopics: [
          'Series and DataFrames fundamentals',
          'Reading CSV, Excel, and JSON data',
          'Inspection: shape, columns, dtypes, head, tail, info, describe',
          'Cleaning: isna, dropna, fillna, drop_duplicates, type coercion (errors="coerce")',
          'Data manipulation: loc, iloc, filtering, sorting, and calculated columns',
          'Grouping and Aggregation: groupby(), agg()',
          'Merging and Joining: merge(), concat()',
        ],
        coreConcepts: 'Pandas is the core workhorse for data analysts. Use loc for label-based indexing and iloc for integer-based indexing. Always check validate="1:m" during merges to avoid accidental row duplication.',
        codeSnippet: `import pandas as pd

# Load & Clean
df = pd.read_csv("orders.csv")
df["region"] = df["region"].str.strip().str.title()
df["order_date"] = pd.to_datetime(df["order_date"], errors="coerce")
df["quantity"] = pd.to_numeric(df["quantity"], errors="coerce")
df = df.drop_duplicates(subset=["order_id", "product_id"])

# GroupBy & Aggregate
summary = df.groupby("region").agg(
    total_revenue=("revenue", "sum"),
    distinct_orders=("order_id", "nunique")
).reset_index()`,
      },
      {
        id: 'da-mod-4-5',
        sectionNumber: 4,
        moduleNumber: 'Module 4.5',
        title: 'Data Visualization with Matplotlib & Seaborn',
        duration: '6-7 Hours',
        summary: 'Line, bar, scatter, box plots, subplots, and correlation heatmaps.',
        subTopics: [
          'Matplotlib pyplot fundamentals: line, bar, histogram, scatter, and box plots',
          'Configuring subplots, titles, axis labels, and legends',
          'Seaborn statistical plots: distribution plots, pairplots, and countplots',
          'Correlation heatmaps with annotated correlation coefficients',
          'Exporting high-resolution figures for executive decks',
        ],
        coreConcepts: 'Use Matplotlib for granular figure control and layout customizations. Use Seaborn for rapid statistical exploration and correlation heatmaps.',
        codeSnippet: `import matplotlib.pyplot as plt
import seaborn as sns

# Correlation Heatmap
sns.heatmap(df.select_dtypes("number").corr(), annot=True, cmap="coolwarm")
plt.title("Numeric Feature Correlations")
plt.tight_layout()
plt.show()`,
      },
      {
        id: 'da-mod-4-6',
        sectionNumber: 4,
        moduleNumber: 'Module 4.6',
        title: 'Exploratory Data Analysis (EDA) Framework',
        duration: '7-8 Hours',
        summary: 'Univariate, bivariate, and multivariate analysis; IQR outlier detection; business insights.',
        subTopics: [
          'Structured EDA workflow: profiling missingness and data distributions',
          'Univariate analysis (single variable distributions and skewness)',
          'Bivariate analysis (relationships between two variables)',
          'Multivariate analysis (segmentation and multi-dimensional interactions)',
          'Outlier detection using Interquartile Range (IQR) and box plots',
          'Synthesizing EDA findings into executive summaries',
        ],
        coreConcepts: 'EDA is structured detective work before building models or reports. Always inspect distributions for skew/outliers, verify whether patterns hold across customer segments, and translate findings into commercial action.',
      },
      {
        id: 'da-mod-4-7',
        sectionNumber: 4,
        moduleNumber: 'Module 4.7',
        title: 'Advanced Python, REST APIs & SQL Automation',
        duration: '6-7 Hours',
        summary: 'REST APIs (requests), MySQL database queries via SQLAlchemy, and chunked CSV processing.',
        subTopics: [
          'Fetching external data from REST APIs using requests with timeouts and error handling',
          'Parsing nested JSON responses into tabular Pandas DataFrames',
          'Connecting Pandas to MySQL/PostgreSQL databases using SQLAlchemy',
          'Executing SQL queries directly into Pandas via pd.read_sql()',
          'Processing large multi-gigabyte CSV files using chunksize',
        ],
        coreConcepts: 'In production pipelines, analysts use Python to ingest data from third-party APIs and query data warehouses directly into memory using SQLAlchemy.',
        codeSnippet: `import requests, pandas as pd
from sqlalchemy import create_engine

# API Extraction
resp = requests.get("https://api.example.com/orders", timeout=20)
resp.raise_for_status()
api_df = pd.DataFrame(resp.json())

# Direct Database Query
engine = create_engine("mysql+pymysql://USER:PASS@HOST/retail_analytics")
sql_df = pd.read_sql("SELECT * FROM orders WHERE order_date >= '2026-01-01'", engine)`,
      },
    ],
  },

  // ----------------------------------------------------------------------------
  // SECTION 5: STATISTICS — FOUNDATION OF DATA ANALYSIS
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-5-stats',
    sectionNumber: 5,
    title: 'Section 5: Statistics — Foundation of Data Analysis',
    priority: 'Essential',
    duration: '3–4 Weeks',
    deliverable: 'Statistical Analysis Report & A/B Test Framework',
    description: 'Summarize distributions accurately, evaluate A/B tests, distinguish correlation from causation, and compute business KPIs.',
    modules: [
      {
        id: 'da-mod-5-1',
        sectionNumber: 5,
        moduleNumber: 'Module 5.1',
        title: 'Statistical Fundamentals & Data Types',
        duration: '4-5 Hours',
        summary: 'Population vs sample, parameter vs statistic, measurement scales (Nominal, Ordinal, Interval, Ratio), sampling bias.',
        subTopics: [
          'Population vs Sample; Parameter vs Statistic',
          'Qualitative vs Quantitative data; Discrete vs Continuous variables',
          'Measurement scales: Nominal, Ordinal, Interval, Ratio',
          'Primary vs Secondary data collection',
          'Sampling methods and avoiding sampling bias',
        ],
        coreConcepts: 'Nominal categories have no order (Region). Ordinal categories have order (Low/Med/High). Interval has no true zero (Celsius). Ratio has a true zero (Sales, Quantity). Surveying only weekday morning shoppers introduces sampling bias.',
      },
      {
        id: 'da-mod-5-2',
        sectionNumber: 5,
        moduleNumber: 'Module 5.2',
        title: 'Descriptive Statistics & Spread',
        duration: '5-6 Hours',
        summary: 'Mean, median, mode, variance, standard deviation, quartiles, IQR, skewness, and kurtosis.',
        subTopics: [
          'Measures of central tendency: Mean, Median, Mode',
          'Measures of dispersion: Range, Variance, Standard Deviation (SD)',
          'Quartiles, percentiles, and Interquartile Range (IQR = Q3 - Q1)',
          'Five-number summary and box plot interpretation',
          'Skewness (left/right) and kurtosis',
        ],
        coreConcepts: 'When data is skewed by extreme values (salaries, order values), report Median and IQR alongside Mean and SD. The median is robust to extreme outliers.',
      },
      {
        id: 'da-mod-5-3',
        sectionNumber: 5,
        moduleNumber: 'Module 5.3',
        title: 'Probability Theory & Bayes Theorem',
        duration: '5-6 Hours',
        summary: 'Addition rule, multiplication rule, conditional probability, independent events, Bayes theorem.',
        subTopics: [
          'Basic probability rules and sample spaces',
          'Addition Rule: P(A or B) = P(A) + P(B) - P(A and B)',
          'Conditional probability: P(A|B) = P(A and B) / P(B)',
          'Independent, dependent, and mutually exclusive events',
          'Introduction to Bayes Theorem and expected value',
        ],
        coreConcepts: 'If events are independent, P(A and B) = P(A) * P(B). If observed overlap is different from this product, the events are dependent.',
      },
      {
        id: 'da-mod-5-4',
        sectionNumber: 5,
        moduleNumber: 'Module 5.4',
        title: 'Probability Distributions & CLT',
        duration: '5-6 Hours',
        summary: 'Normal and standard normal distributions, Z-scores, Binomial, Poisson, and Central Limit Theorem.',
        subTopics: [
          'Normal distribution and the empirical rule (68-95-99.7)',
          'Z-score calculation: z = (x - μ) / σ',
          'Discrete distributions: Binomial and Poisson',
          'Sampling distributions and the Central Limit Theorem (CLT)',
        ],
        coreConcepts: 'A Z-score measures how many standard deviations a value sits from the mean. By the CLT, sample means tend toward a normal distribution as sample size grows, enabling confidence intervals.',
      },
      {
        id: 'da-mod-5-5',
        sectionNumber: 5,
        moduleNumber: 'Module 5.5',
        title: 'Inferential Statistics & Hypothesis Testing',
        duration: '6-7 Hours',
        summary: 'Null and Alternative hypotheses, p-values, Type I/II errors, t-test, ANOVA, and Chi-Square.',
        subTopics: [
          'Standard error and Confidence Intervals (95% CI)',
          'Null (H0) and Alternative (H1) hypotheses',
          'Significance level (α = 0.05) and p-value interpretation',
          'Type I (false positive) and Type II (false negative) errors',
          'Statistical tests: Two-sample t-test, ANOVA, Chi-Square test',
        ],
        coreConcepts: 'A p-value is the probability of observing data at least this extreme assuming the null hypothesis is true. If p < 0.05, reject H0 and report both effect size and confidence interval.',
      },
      {
        id: 'da-mod-5-6',
        sectionNumber: 5,
        moduleNumber: 'Module 5.6',
        title: 'Correlation and Regression Analysis',
        duration: '5-6 Hours',
        summary: 'Pearson vs Spearman, correlation vs causation fallacy, linear regression, R-squared, residuals.',
        subTopics: [
          'Covariance and Pearson linear correlation coefficient (-1 to +1)',
          'Spearman rank correlation for non-linear monotonic data',
          'The Correlation does not imply Causation principle',
          'Simple and multiple linear regression equations',
          'Coefficient of determination (R²) and residual diagnostics',
        ],
        coreConcepts: 'Correlation measures association, never causation. Always inspect residuals and confounding factors (seasonality, discounts) before concluding one variable drove another.',
      },
      {
        id: 'da-mod-5-7',
        sectionNumber: 5,
        moduleNumber: 'Module 5.7',
        title: 'Business and Product Analytics Statistics',
        duration: '6-7 Hours',
        summary: 'A/B testing, CAC, CLV, Churn Rate, Retention, cohort analysis, and statistical significance.',
        subTopics: [
          'A/B testing methodology: randomization, sample size, guardrail metrics',
          'Customer metrics: CAC (Customer Acquisition Cost), CLV (Customer Lifetime Value)',
          'Retention and Churn Rate calculations',
          'Cohort and Funnel analysis',
          'Statistical significance vs practical business significance',
        ],
        coreConcepts: 'Conversion Rate = Conversions / Visitors. CAC = Total Campaign Spend / New Customers. Before declaring an A/B test winner, verify statistical significance AND business profitability.',
        codeSnippet: `Conversion Rate = Conversions / Visitors
CAC = Total Campaign Spend / New Customers Acquired
Churn Rate = Customers Lost in Period / Customers at Start of Period`,
      },
    ],
  },

  // ----------------------------------------------------------------------------
  // SECTION 6: BUSINESS UNDERSTANDING, STORYTELLING & AI
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-6-business',
    sectionNumber: 6,
    title: 'Section 6: Business Skills, Industry Tools & AI Workflows',
    priority: 'Essential',
    duration: 'Integrated',
    deliverable: 'Executive Storytelling Deck & Portfolio Repo',
    description: 'Translate stakeholder questions into metrics, communicate insights to leadership, use GitHub for version control, and leverage AI responsibly.',
    modules: [
      {
        id: 'da-mod-6-1',
        sectionNumber: 6,
        moduleNumber: 'Module 6.1',
        title: 'Business Understanding & KPIs',
        duration: '4-5 Hours',
        summary: 'Decomposing business questions into measurable KPIs (AOV, Gross Margin, ROI, CLV).',
        subTopics: [
          'Translating vague requests into measurable analytical questions',
          'Decomposing Revenue = Orders * Average Order Value (AOV)',
          'Tracking Gross Margin = (Revenue - Cost) / Revenue',
          'Calculating ROI = (Net Gain / Cost) * 100',
          'Domain KPIs across Sales, Marketing, Finance, HR, and Operations',
        ],
        coreConcepts: 'Technical tools are only half the job. Companies hire analysts who understand business goals and can decompose high-level metrics into actionable drivers.',
      },
      {
        id: 'da-mod-6-2',
        sectionNumber: 6,
        moduleNumber: 'Module 6.2',
        title: 'Data Communication & Executive Storytelling',
        duration: '4-5 Hours',
        summary: 'Structured communication: What happened -> Why did it happen -> What should we do next.',
        subTopics: [
          'Structuring presentations around the 3-step loop: What -> Why -> Action',
          'Tailoring technical findings for non-technical executives',
          'Designing concise 4-sentence executive summaries',
          'Avoiding jargon and communicating uncertainty honestly',
        ],
        coreConcepts: 'Never just deliver tables of numbers. Every report must answer: 1. What happened? 2. Why did it happen? 3. What concrete action should the company take next?',
      },
      {
        id: 'da-mod-6-3',
        sectionNumber: 6,
        moduleNumber: 'Module 6.3',
        title: 'Industry Tools & Priority Matrix',
        duration: '4-5 Hours',
        summary: 'Git & GitHub, Google Sheets, PostgreSQL, Snowflake/BigQuery, Tableau overview.',
        subTopics: [
          'Git & GitHub: repositories, commits, branches, and clear portfolio READMEs',
          'Google Sheets: cloud spreadsheets and real-time collaboration',
          'PostgreSQL and cloud data warehouses (Snowflake, BigQuery)',
          'Tableau vs Power BI comparative landscape',
        ],
        coreConcepts: 'Maintain clean GitHub repositories for your portfolio projects with comprehensive README documentation describing the problem, dataset, approach, and findings.',
      },
      {
        id: 'da-mod-6-4',
        sectionNumber: 6,
        moduleNumber: 'Module 6.4',
        title: 'AI-Assisted Workflows & Responsible AI',
        duration: '3-4 Hours',
        summary: 'Using GenAI for syntax debugging, testing edge cases, avoiding hallucinations, and data privacy.',
        subTopics: [
          'Using GenAI as a productivity multiplier for debugging code and drafting queries',
          'Validating AI-generated SQL and DAX against sample test data',
          'Recognizing and guarding against hallucinated functions',
          'Strict data privacy: never pasting customer PII or credentials into public models',
        ],
        coreConcepts: 'Generative AI is a powerful assistant for speeding up boilerplate syntax, but you must understand every line of code it outputs. Never compromise enterprise security.',
      },
    ],
  },

  // ----------------------------------------------------------------------------
  // SECTION 7: INTEGRATED BUSINESS CASES & PORTFOLIO PROJECTS
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-7-portfolio',
    sectionNumber: 7,
    title: 'Section 7: Integrated Business Cases, Portfolio Projects & 24-Week Plan',
    priority: 'Essential',
    duration: '2 Weeks',
    deliverable: '5 Portfolio Projects on GitHub & 24-Week Roadmap',
    description: 'Solve real-world business cases, ship 5 compulsory portfolio projects with full documentation, and follow the structured 24-week roadmap.',
    modules: [
      {
        id: 'da-mod-7-1',
        sectionNumber: 7,
        moduleNumber: 'Module 7.1',
        title: 'Part A: 5 Integrated Business Cases (Interview Practice)',
        duration: '6-8 Hours',
        summary: 'Sales Decline, Customer Churn, Campaign Choice, Delivery Delays, and Executive Dashboard cases.',
        subTopics: [
          'Case 1: Sales Decline (Decomposing 12% revenue drop using SQL and Power BI)',
          'Case 2: Customer Churn (Cohort analysis and cancellation rates)',
          'Case 3: Campaign Choice (A/B testing and customer acquisition economics)',
          'Case 4: Delivery Delays (Hypothesis testing and process optimization)',
          'Case 5: Executive Dashboard (Single-page KPI, margin, and targets architecture)',
        ],
        coreConcepts: 'These 5 scenarios mirror standard technical interview case studies. Always articulate your structured investigation plan before jumping into formulas.',
      },
      {
        id: 'da-mod-7-2',
        sectionNumber: 7,
        moduleNumber: 'Module 7.2',
        title: 'Part B: 5 Compulsory Portfolio Projects',
        duration: '10-12 Hours',
        summary: 'Excel Sales Analysis, SQL Employee/Dept, Power BI E-Commerce, Python Customer EDA, Statistics A/B.',
        subTopics: [
          'Project 1 (Excel): Sales Performance Analysis on 10,000+ rows with PivotTables',
          'Project 2 (SQL): Employee & Department Analysis with CTEs and Window Functions',
          'Project 3 (Power BI): E-Commerce Business Intelligence Star Schema & DAX',
          'Project 4 (Python): Customer Behaviour EDA with Pandas, Matplotlib, and Seaborn',
          'Project 5 (Statistics): Marketing Campaign Analysis with hypothesis testing and CAC',
        ],
        coreConcepts: 'Every project must follow the standard portfolio structure: Business Problem -> Data Source -> Cleaning Steps -> Analysis -> Visualizations -> Recommendations.',
      },
      {
        id: 'da-mod-7-3',
        sectionNumber: 7,
        moduleNumber: 'Module 7.3',
        title: 'Part C: Recommended 24-Week Learning Sequence',
        duration: '2 Hours',
        summary: 'Structured 24-week timeline covering Excel (W1-4), SQL (W5-9), Power BI (W10-14), Python (W15-19), Stats (W20-22), and Portfolio (W23-24).',
        subTopics: [
          'Weeks 1–4: Excel fundamentals, formulas, cleaning, PivotTables, and dashboards',
          'Weeks 5–9: SQL database basics, queries, joins, subqueries, CTEs, and window functions',
          'Weeks 10–14: Power BI Power Query, Star Schema, DAX, visuals, and publishing',
          'Weeks 15–19: Python fundamentals, NumPy, Pandas, EDA, and Matplotlib/Seaborn',
          'Weeks 20–22: Statistics, distributions, hypothesis testing, and regression',
          'Weeks 23–24: Integrated business cases, GitHub portfolio, and mock interviews',
        ],
        coreConcepts: 'Dedicate 2 hours daily for concepts and 1-2 hours for hands-on practice. Master subjects sequentially for solid retention.',
      },
    ],
  },

  // ----------------------------------------------------------------------------
  // SECTION 8: MASTER INDUSTRY-READINESS ASSESSMENT CHECKLIST
  // ----------------------------------------------------------------------------
  {
    id: 'da-sec-8-checklist',
    sectionNumber: 8,
    title: 'Section 8: Master Industry-Readiness Assessment Checklist',
    priority: 'Essential',
    duration: 'Ongoing',
    deliverable: 'PL-300 Certification & Technical Readiness Verification',
    description: 'Verify your independent practical capabilities across Excel, SQL, Power BI, Python, Statistics, and Professional standards.',
    modules: [
      {
        id: 'da-mod-8-1',
        sectionNumber: 8,
        moduleNumber: 'Module 8.1',
        title: 'Master Industry-Readiness Assessment & PL-300 Checklist',
        duration: '3-4 Hours',
        summary: 'Comprehensive readiness benchmarks across all 6 core pillars plus official Microsoft PL-300 roadmap.',
        subTopics: [
          'Excel: Clean 10k+ rows, IFS, XLOOKUP, INDEX-MATCH, PivotTables, Power Query',
          'SQL: Complex SELECT, joins, GROUP BY/HAVING, CTEs, Window Functions (DENSE_RANK, LAG)',
          'Power BI: Clean in Power Query, 1:* Star Schema, CALCULATE, SUMX, RLS',
          'Python: NumPy vectorization, Pandas cleaning/groupby, Matplotlib/Seaborn EDA, SQLAlchemy',
          'Statistics: Median/IQR, Z-scores, t-tests, ANOVA, Chi-square, correlation vs causation, A/B testing',
          'Professional: GitHub portfolio with 3-5 end-to-end projects, clear READMEs, executive storytelling',
          'Official Microsoft Power BI Data Analyst Certification (PL-300) roadmap',
        ],
        coreConcepts: 'Mark an item complete only when you can perform it independently on an unfamiliar dataset and explain your reasoning aloud as you would in an interview.',
      },
    ],
  },
];
