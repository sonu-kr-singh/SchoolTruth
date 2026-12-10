# Odisha school directory data and verification

## Uploaded workbook integrated
The project includes `odisha_school_records_uploaded_4000.csv`, extracted from the user-provided workbook `642439014-Consolidated-Sheet-Schools.xlsx` (worksheet `4000`).

- 4,000 rows
- 4,000 unique UDISE codes
- All 30 Odisha districts represented
- Source fields: serial number, district, block, school name, UDISE code
- No village field or explicit management-type field was present

District spellings have been normalized to the project's 30-district names (for example Bolangir → Balangir, Sonepur → Subarnapur, Sunderगढ़/Sundergarh → Sundargarh). School names, blocks and UDISE codes were retained from the workbook after trimming whitespace.

**Classification:** all 4,000 imported rows are marked `UNVERIFIED` because the workbook does not explicitly identify management type. They are stored in the database and visible to authorised administrators, but are excluded from the public government-school directory and government-school totals until verified. Village is left blank because it was not supplied.

## Import the included records
Start the backend and sign in as an administrator. From the project root, run:

```powershell
python scripts/import_odisha_schools.py docs/odisha_school_records_uploaded_4000.csv --email admin@your-domain.org --password "YOUR_ADMIN_PASSWORD" --source "User-provided Consolidated Sheet Schools workbook, worksheet 4000"
```

The import is idempotent by UDISE code: existing records are updated, not duplicated. `UNVERIFIED` rows are not publicly listed as government schools.

## Verify and classify
Obtain an authoritative current school-level register from Odisha School & Mass Education Department / UDISE+. Confirm management category, operational status and reporting year against each UDISE code before changing a record to `GOVERNMENT`. Do not treat the 4,000-row workbook as the complete statewide government-school register.

Official reference sources:
- UDISE+ official portal: https://www.udiseplus.gov.in/
- Know Your School: https://kys.udiseplus.gov.in/
- Odisha RTE school information: https://rteparadarshi.odisha.gov.in/odisha/general-information
