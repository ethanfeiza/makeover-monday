# 2026W49 Airline Delays

- Data: FlightAware, airline delays and cancellations
- Original author / credit: FlightAware
- Source URL: TBD
- Licence / terms note: TBD
- Hosted: https://ethanfeiza.github.io/makeover-monday/2026W49/static/index.html
- Local preview: `python app.py` (or `python -m http.server` from this folder), open `/static/index.html`

## Tableau Public handoff checklist
- [ ] Open `~/00. Makeover Monday/Workbooks/2026W49 Airline Delays.twb` in Tableau Desktop and confirm the Web Page object renders the hosted URL (HTTPS; the repo is pushed and Pages is built)
- [ ] The data source is the local `data/` file: use an extract (Data > Extract) or keep the file in the packaged workbook so Tableau Public can read it
- [ ] Dashboard size is fixed and matches the design frame
- [ ] File > Save to Tableau Public As...; title: `Airline Delays`; description: one sentence of the finding + "Data: FlightAware, airline delays and cancellations. #MakeoverMonday"
- [ ] Open the published page logged out; confirm the framed dashboard loads, tooltips follow the cursor, and the page is not blocked
- [ ] Add the Tableau Public URL below

Tableau Public URL:

## Method notes
- Airlines/airports are filtered to US carriers and US mainland airports (see data/prep.py). The airline/airport sheets list only each day's ~100 most-disrupted rows worldwide.
- Flights per row are estimated as count / % (using whichever of cancelled/delayed has the larger %, skipped when both are 0), summed over the listed days; shares = sum(count) / sum(estimated flights).
