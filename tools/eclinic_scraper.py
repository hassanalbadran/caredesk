#!/usr/bin/env python3
"""
e-clinic scraper for the clinic PC (NOT part of the CareDesk installer).
Connects to the local SQL Server instance (default  localhost\\MORABSQLE, Windows authentication), reads ONLY (SELECT) the
patients and visits tables and writes a folder you import into CareDesk (Settings > Import):
    caredesk-export/eclinic-export.json  patients.csv  visits.csv  schema-report.json (table/column names only, no patient data)

    py -m pip install pyodbc
    py tools\\eclinic_scraper.py                       # default server, Windows login of the current user
    py tools\\eclinic_scraper.py --server "localhost\\MORABSQLE" --database NAME --out D:\\export
    py tools\\eclinic_scraper.py --user sa             # SQL login instead of Windows (password prompted)
Needs the folder tools\\eclinic-export next to this file (it holds the shared reader). Delete the output folder after importing: it has patient data.
"""
import argparse, getpass, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'eclinic-export'))
try:
    import eclinic_export as E
except ImportError:
    sys.exit('tools/eclinic-export/eclinic_export.py not found: copy the whole "tools" folder to the clinic PC.')

def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--server', default=r'localhost\MORABSQLE'); ap.add_argument('--database'); ap.add_argument('--user'); ap.add_argument('--out', default='caredesk-export'); ap.add_argument('--dump-all', action='store_true', help='also write every table as CSV')
    a = ap.parse_args(argv); win = not a.user; pw = '' if win else (os.environ.get('ECLINIC_PASSWORD') or getpass.getpass('Password: '))
    dbs = [a.database] if a.database else E.mssql_databases(a.server, a.user, pw, windows=win); print('databases:', ', '.join(dbs))
    srcs = []
    try:
        srcs = [E.MssqlSource(a.server, a.user, pw, d, windows=win) for d in dbs]
        rep = E.write_outputs(srcs, a.out, a.dump_all)
    finally:
        for s in srcs: s.close()
    print('patients: %d   visits: %d   -> %s' % (rep['counts']['patients'], rep['counts']['visits'], os.path.abspath(a.out)))
    for p in rep['picked']: print('  %s: patients table = %s, visit tables = %s' % (p['source'], p.get('patient_table'), ', '.join(p.get('visit_tables', [])) or '-'))
    return 0

if __name__ == '__main__': sys.exit(main())
