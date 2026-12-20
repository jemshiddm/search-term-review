# Search Term Review

[Open the live tool](https://jemshiddm.github.io/search-term-review/) or run it offline. Review Google Ads search terms and ad schedules. See which queries deserve a closer look, how much of the spend is visible, and which rows have missing data. Designed for local service teams that compare ad reports with calls and messages.

## Try it in two minutes

1. Download the source ZIP, extract all files and open **index.html** in a modern desktop browser. Keep both JavaScript files beside it. No installation, account, API key or server is required.
2. Start with the fictional example. Select **Review**. With the example minimum of AED 20, two groups appear with AED 79 in combined spend. One term occurs twice in the input. Its AED 42 and AED 3 are combined.
3. Choose **Open report** to read one unsegmented Search terms or Ad schedule CSV or TSV. Compare the named spend with the search terms subtotal. Check any warnings before making decisions.
4. Set a minimum spend appropriate for your report. Search by term, campaign or ad group. **Export view** saves all filtered results, including later pages. Summary cards always cover the whole imported report.
5. Verify conversion reporting, actual enquiries, search intent and conversion delays before changing campaigns. A review flag is a prompt to investigate. It does not establish waste. No changes are sent to Google Ads.

## Data contract

Use English headings, a decimal point, and one currency. Include Clicks, Cost, Conversions and exactly one grouping column, either Search term or Day & time. Optional fields are Campaign, Ad group and Currency code. UTF-8 and BOM-marked UTF-16 files up to 10 MiB are supported. Use a comma, tab or semicolon separator. Quote fields containing separators. The example is in sample.csv.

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

## Pasting in 0.3.2

Select **Paste table**, then paste copied cells with Ctrl+V or ⌘V. **Paste from clipboard** requests clipboard access only when selected and replaces the text in the box. If permission is unavailable, use the keyboard shortcut, right-click and paste, or drop one CSV in the box.

Check the received line count and select **Import table**. The confirmation gives the accepted row and group counts. Pasting the fictional example reproduces the demo totals. Cancel discards the paste and restores the previous report.

## Import troubleshooting in 0.3.1

Use **Open report** for CSV and TSV files. The importer recognizes invisible formatting marks in headings, several Day & time labels, UTF-16 files without a byte order mark and single-column re-exports that wrap each record in quotes.

If a file fails, choose **Paste table**. Copy the header and data cells from your spreadsheet, paste them into the box and choose **Import table**. Confirm the source line changes to Pasted table. A failed import opens the paste panel with an explanation. If Google Ads exported an archive, extract the report first.

## Ad schedules in 0.3.0

Choose **Schedule demo** or import an English Google Ads Ad schedule CSV. The **Day & time** column switches the table to time slots. Repeated slots are grouped within each campaign and ad group. The minimum spend starts at zero so every slot with positive spend and zero recorded conversions is visible under Review. Consider sample size and reporting delays before acting.

- Schedule and campaign totals are excluded from calculations. The schedule subtotal is checked against spend in the accepted rows.
- Cost per conversion uses total accepted spend divided by total recorded conversions. It is unavailable when conversions are zero.
- **Export view** preserves the Day & time heading in the filtered CSV. The example schedule is fictional. Select **Search demo** to switch back.

## Changes in 0.2.0

- A search term group with valid and invalid rows for the same campaign and ad group now displays **Incomplete**. Its partial figures remain in the totals for valid rows, but the group is kept out of Review. This warning survives a round trip through the exported CSV. Correct the original file and import again. The warning depends on matching group keys, so verify all omitted rows before acting.
- Open **Check omitted records** to see the first 100 record numbers and problem fields. Rows with no usable figures are omitted entirely.
- The importer rejects repeated named or other search term subtotals. If currency codes are provided, all usable terms must have one consistent code.

## Try a feedback task

Open the fictional demo and find which search term has AED 45 in combined spend. Try exporting just that term. If anything is unclear, [open a public issue](https://github.com/jemshiddm/search-term-review/issues/new) with the following details.

    Version and browser
    What I tried
    What I expected
    What happened
    One change that would help

Use the built-in demo or made-up values. Keep real queries, account details, exports, email addresses and screenshots of private reports out of public issues.
