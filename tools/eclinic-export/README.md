# CareDesk e-clinic export tool

Separate from the CareDesk installer. Run it on the clinic PC: it signs in to the e-clinic server, finds the data files, and writes a folder you import into CareDesk.

**Read-only.** It only lists and downloads files (FTP) or runs SELECT (SQL Server). Nothing on the server is changed.
**Passwords** are typed in each run, kept in memory only, never saved or written to the report.

## Run
```
python eclinic_export.py                      # window (if Tk exists) or prompts
python eclinic_export.py scan --host <ftp-host> --user <user>     # password is prompted
python eclinic_export.py export --local work  # re-run the export from files already downloaded
python eclinic_export.py sql --host <host> --user <sa-user>       # if the server is SQL Server (needs: pip install pyodbc)
```
Or download `eclinic-export.exe` from the GitHub release tagged `tools-v*` (built by `.github/workflows/eclinic-tool.yml`) — no Python needed.

## Output (`caredesk-export/`)
- `eclinic-export.json` – patients + visits (import into CareDesk: Settings > Import)
- `patients.csv`, `visits.csv`
- `schema-report.json` – table/column names and row counts only (**no patient data**); send it to the developer if the automatic mapping missed something.
- Delete the folder after importing: it contains patient data.

## Formats understood
SQLite, SQL dumps (`.sql`), CSV, JSON, zip/gz of those. Access `.mdb` needs `mdbtools`. SQL Server `.bak` must be restored first (use `sql` mode on the live server instead).

## Tests
`python -m unittest test_eclinic_export`
