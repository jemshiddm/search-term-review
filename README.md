# Search Term Review

An offline tool for Google Ads search terms. See which queries deserve a closer look, how much of the spend is visible, and which rows have missing data. Designed for local service teams that compare ad reports with calls and messages.

## Try it in two minutes

1. Download the source ZIP, extract all files and open **index.html** in a modern desktop browser. Keep both JavaScript files beside it. No installation, account, API key or server is required.
2. Start with the fictional example. Select **Review**. With the example minimum of AED 20, two groups appear with AED 79 in combined spend. One term occurs twice in the input. Its AED 42 and AED 3 are combined.
3. Choose **Open report** to read one unsegmented search terms CSV or TSV. Compare the named spend with the search terms subtotal. Check any warnings before making decisions.
4. Set a minimum spend appropriate for your report. Search by term, campaign or ad group. **Export view** saves all filtered results, including later pages. Summary cards always cover the whole imported report.
5. Verify conversion reporting, actual enquiries, search intent and conversion delays before changing campaigns. A review flag is a prompt to investigate. It does not establish waste. No changes are sent to Google Ads.

## Data contract

Use English headings, a decimal point, and one currency. Required fields are Search term, Clicks, Cost and Conversions. Optional fields are Campaign, Ad group and Currency code. UTF-8 and BOM-marked UTF-16 files up to 10 MiB are supported. Use a comma, tab or semicolon separator. Quote fields containing separators. The example is in sample.csv.

- Costs and conversions must be nonnegative numbers. Clicks must be whole numbers. Invalid rows are counted and omitted. Check the original file for missing values. Displayed spend rounds to two decimal places.
- Terms are trimmed and compared case-insensitively within each campaign and ad group. Missing grouping columns combine terms across the missing dimension. Overlapping rows can double-count spend. Use one unsegmented export.
- Rows starting with Total: are excluded. If the report includes a single Other search terms subtotal, coverage is named spend divided by named plus other spend. Missing other spend is unknown. Avoid reports with repeated subtotal sections.
- Review requires positive spend at or above the minimum and zero recorded conversions. Converted includes fractional credits. Monitor covers other active groups. No activity means zero spend, clicks and conversions.

## Privacy and contributions

The application runs locally without analytics, external scripts or network calls. Reload to clear the current report. Exported files remain on disk. Never post client exports, customer identifiers or screenshots of real accounts in issues or pull requests.

To report an issue, include the browser, a tiny fictional CSV, the expected outcome and what happened instead. For changes, add a regression test and run the suite with Node.js 20 or later.

    node --test review.test.js

The parser, grouping rules and CSV export live in review.js. The browser interface is in index.html and app.js. Suggested contributions include additional language headers and support for decimal-comma exports with explicit locale selection.

Independent project. No affiliation with Google. MIT license.
