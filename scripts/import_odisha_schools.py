#!/usr/bin/env python3
"""Import an official Odisha government-school CSV into SchoolTruth."""
import argparse, csv, json, sys, urllib.request, urllib.error

REQUIRED = ["name", "udiseCode", "district", "block", "village", "managementType"]

def request(url, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.loads(response.read().decode())

def main():
    p = argparse.ArgumentParser(description="Import verified Odisha government school records.")
    p.add_argument("csv_file", help="Official CSV with required columns; do not use estimated or invented records.")
    p.add_argument("--api", default="http://localhost:4000/api")
    p.add_argument("--email", required=True)
    p.add_argument("--password", required=True)
    p.add_argument("--source", required=True, help="Official source and academic year, e.g. Odisha RTE verified school register, AY 2026-27")
    args = p.parse_args()

    with open(args.csv_file, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        missing = [c for c in REQUIRED if c not in (reader.fieldnames or [])]
        if missing:
            sys.exit("CSV is missing columns: " + ", ".join(missing))
        rows = []
        seen = set()
        for line, row in enumerate(reader, start=2):
            item = {k: (row.get(k) or "").strip() for k in REQUIRED}
            required = ["name", "udiseCode", "district", "block"]
            if not all(item[k] for k in required):
                print(f"Skipping line {line}: a required school field is blank.", file=sys.stderr)
                continue
            classification = item["managementType"].upper()
            if classification in ("GOVERNMENT", "GOVT", "GOVERNMENT SCHOOL"):
                item["managementType"] = "GOVERNMENT"
            elif classification in ("UNVERIFIED", "UNKNOWN", ""):
                item["managementType"] = "UNVERIFIED"
            else:
                print(f"Skipping line {line}: unsupported management type {classification}.", file=sys.stderr)
                continue
            if item["udiseCode"] in seen:
                print(f"Skipping duplicate UDISE code on line {line}: {item['udiseCode']}", file=sys.stderr)
                continue
            seen.add(item["udiseCode"])
            rows.append(item)

    if not rows:
        sys.exit("No valid school rows found. Nothing was imported.")
    login = request(args.api.rstrip("/") + "/auth/login", "POST",
                    {"email": args.email, "password": args.password})
    token = login.get("token")
    if not token:
        sys.exit("Login did not return an administrator token.")
    created = updated = skipped = 0
    for start in range(0, len(rows), 5000):
        result = request(args.api.rstrip("/") + "/schools/bulk-import", "POST",
                         {"schools": rows[start:start+5000]}, token)
        created += result.get("created", 0)
        updated += result.get("updated", 0)
        skipped += result.get("skipped", 0)
    print(json.dumps({"source": args.source, "records_in_csv": len(rows),
                      "created": created, "updated": updated, "skipped": skipped,
                      "note": "Import totals are not proof of complete statewide coverage. Compare distinct UDISE codes against the official register and reporting year."}, indent=2))

if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as e:
        print(f"API error {e.code}: {e.read().decode(errors='replace')}", file=sys.stderr)
        sys.exit(1)
