#!/usr/bin/env python3
"""
CareDesk e-clinic export tool  (separate from the CareDesk installer)

Run it on the clinic PC. It signs in to the e-clinic server (FTP, and optionally SQL Server), finds the data files, and writes ONE folder you hand to CareDesk:
    eclinic-export.json   {"patients":[...], "visits":[...]}   <- Settings > Import in CareDesk reads "patients"
    patients.csv, visits.csv
    schema-report.json    table names / columns / row counts only (NO patient data) -> safe to send to the developer to improve the mapping

Rules: read-only (FTP LIST/RETR, SQL SELECT only) - nothing on the server is changed. Passwords are typed in, kept in memory, and never written to disk.
Needs only Python 3.8+ (standard library). Optional: `pip install pyodbc` for SQL Server, `mdbtools` for .mdb files.

    python eclinic_export.py                       # window (if Tk exists) or prompts
    python eclinic_export.py scan   --host H --user U            # list server files, download candidate databases into ./work
    python eclinic_export.py export --local work                 # build the export from downloaded / local files
    python eclinic_export.py sql    --host H --user U            # SQL Server instead of files (needs pyodbc)
Password: prompted, or environment variable ECLINIC_PASSWORD.
"""
import argparse, csv, ftplib, getpass, gzip, io, json, os, re, shutil, sqlite3, ssl, subprocess, sys, zipfile
from datetime import datetime

DB_EXT = ('.sqlite', '.sqlite3', '.db', '.s3db', '.mdb', '.accdb', '.sql', '.bak', '.csv', '.json', '.xml', '.zip', '.gz', '.7z', '.rar')
SKIP_DIRS = {'.', '..'}
MAX_FILE = 300 * 1024 * 1024
log = print

# ------------------------------------------------------------------ FTP
def connect(host, user, password, port=21, tls='auto', timeout=30):
    """Explicit FTPS first (modern hosts require it), plain FTP as fallback. Returns a logged-in FTP object."""
    errors = []
    modes = ['tls', 'plain'] if tls == 'auto' else [tls]
    for mode in modes:
        ftp = None
        try:
            if mode == 'tls':
                ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE  # shared hosting certificates rarely match the host name
                ftp = ftplib.FTP_TLS(context=ctx, timeout=timeout)
            else:
                ftp = ftplib.FTP(timeout=timeout)
            ftp.connect(host, port); ftp.login(user, password)
            if mode == 'tls': ftp.prot_p()
            ftp.set_pasv(True); log('connected (%s)' % ('FTPS' if mode == 'tls' else 'FTP')); return ftp
        except Exception as e:  # noqa
            errors.append('%s: %s' % (mode, e));
            try: ftp and ftp.close()
            except Exception: pass
    raise ConnectionError('; '.join(errors))

DOS = re.compile(r'^(\d\d-\d\d-\d\d\d?\d?)\s+(\d\d?:\d\d\s*[AP]M)\s+(<DIR>|\d+)\s+(.+)$')
UNIX = re.compile(r'^([\-dl])[rwxsStT\-]{9}\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\w{3}\s+\d+\s+[\d:]+\s+(.+)$')
def parse_list_line(line):
    """-> (name, is_dir, size) for IIS (DOS style) and Unix style LIST lines, else None."""
    line = line.rstrip('\r\n'); m = DOS.match(line.strip())
    if m: return m.group(4), m.group(3) == '<DIR>', 0 if m.group(3) == '<DIR>' else int(m.group(3))
    m = UNIX.match(line)
    if m: return m.group(3), m.group(1) == 'd', int(m.group(2))
    return None

def listdir(ftp, path):
    """[(name, is_dir, size)] using MLSD when the server has it, LIST otherwise."""
    out = []
    try:
        for name, facts in ftp.mlsd(path, facts=['type', 'size']):
            t = facts.get('type', '')
            if name in SKIP_DIRS or t in ('cdir', 'pdir'): continue
            out.append((name, t == 'dir', int(facts.get('size', 0) or 0)))
        return out
    except (ftplib.error_perm, ftplib.error_reply, AttributeError):
        pass
    lines = []; ftp.retrlines('LIST ' + path if path not in ('', '/') else 'LIST', lines.append)
    for l in lines:
        p = parse_list_line(l)
        if p and p[0] not in SKIP_DIRS: out.append(p)
    return out

def walk(ftp, root='/', max_entries=5000, max_depth=8):
    found = []; stack = [(root, 0)]
    while stack and len(found) < max_entries:
        path, depth = stack.pop()
        try: entries = listdir(ftp, path)
        except Exception as e: log('  cannot list %s (%s)' % (path, e)); continue
        for name, is_dir, size in entries:
            full = (path.rstrip('/') + '/' + name)
            found.append({'path': full, 'dir': is_dir, 'size': size})
            if is_dir and depth < max_depth: stack.append((full, depth + 1))
    return found

def candidates(entries):
    return [e for e in entries if not e['dir'] and e['path'].lower().endswith(DB_EXT) and 0 < e['size'] <= MAX_FILE]

def download(ftp, entries, dest):
    os.makedirs(dest, exist_ok=True); got = []
    for e in entries:
        local = os.path.join(dest, e['path'].strip('/').replace('/', '__'))
        try:
            with open(local, 'wb') as f: ftp.retrbinary('RETR ' + e['path'], f.write)
            got.append(local); log('  downloaded %s (%d KB)' % (e['path'], e['size'] // 1024))
        except Exception as ex: log('  FAILED %s: %s' % (e['path'], ex))
    return got

def scan(host, user, password, port=21, tls='auto', work='work'):
    ftp = connect(host, user, password, port, tls)
    try:
        entries = walk(ftp); cand = candidates(entries)
        os.makedirs(work, exist_ok=True)
        with open(os.path.join(work, 'server-files.txt'), 'w', encoding='utf-8') as f:  # a listing only: no credentials, no data
            for e in sorted(entries, key=lambda x: x['path']): f.write('%s\t%s\t%d\n' % ('DIR' if e['dir'] else 'FILE', e['path'], e['size']))
        log('server has %d entries, %d look like data files' % (len(entries), len(cand)))
        return download(ftp, cand, work)
    finally:
        try: ftp.quit()
        except Exception: pass

# ------------------------------------------------------------------ sources: every format becomes  tables() / columns(t) / rows(t)
class Source:
    name = ''
    def tables(self): return []
    def columns(self, t): return []
    def rows(self, t, limit=None): return iter(())
    def close(self): pass

def q(s): return '"' + s.replace('"', '""') + '"'

class SqliteSource(Source):
    def __init__(self, path, name=None):
        self.name = name or os.path.basename(path); self.db = sqlite3.connect('file:%s?mode=ro' % path.replace('\\', '/'), uri=True); self.db.text_factory = lambda b: b.decode('utf-8', 'replace')
    def tables(self): return [r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    def columns(self, t): return [r[1] for r in self.db.execute('PRAGMA table_info(%s)' % q(t))]
    def rows(self, t, limit=None):
        cols = self.columns(t); cur = self.db.execute('SELECT * FROM %s%s' % (q(t), ' LIMIT %d' % limit if limit else ''))
        for r in cur: yield dict(zip(cols, r))
    def close(self): self.db.close()

class MemSource(Source):
    """tables held in memory (CSV / JSON / SQL dump)."""
    def __init__(self, name, tables): self.name = name; self.t = tables
    def tables(self): return sorted(self.t)
    def columns(self, t): return list(self.t[t][0].keys()) if self.t.get(t) else []
    def rows(self, t, limit=None): return iter(self.t[t][:limit] if limit else self.t[t])

def read_csv(path):
    raw = open(path, 'rb').read()
    for enc in ('utf-8-sig', 'cp1256', 'latin-1'):
        try: text = raw.decode(enc); break
        except UnicodeDecodeError: continue
    dialect = csv.Sniffer().sniff(text[:4096], delimiters=',;\t|') if text.strip() else csv.excel
    return list(csv.DictReader(io.StringIO(text), dialect=dialect))

def _split_values(s):
    rows, row, cur, inq, i = [], None, '', False, 0
    while i < len(s):
        c = s[i]
        if inq:
            if c == "'" and s[i + 1:i + 2] == "'": cur += "'"; i += 1
            elif c == '\\' and i + 1 < len(s): cur += s[i + 1]; i += 1
            elif c == "'": inq = False
            else: cur += c
        else:
            if c == "'": inq = True
            elif c == '(': row = []; cur = ''
            elif c == ',' and row is not None: row.append(cur.strip()); cur = ''
            elif c == ')' and row is not None: row.append(cur.strip()); rows.append(row); row = None; cur = ''
            elif row is not None: cur += c
        i += 1
    return [[None if v.upper() == 'NULL' else v for v in r] for r in rows]

def read_sql_dump(text):
    tables = {}
    for m in re.finditer(r'INSERT\s+INTO\s+[`"\[]?([\w؀-ۿ]+)[`"\]]?\s*(?:\(([^)]*)\))?\s*VALUES\s*(.+?);\s*(?:\n|$)', text, re.S | re.I):
        name = m.group(1); cols = [c.strip(' `"[]') for c in m.group(2).split(',')] if m.group(2) else None
        for vals in _split_values(m.group(3)):
            c = cols or ['c%d' % i for i in range(len(vals))]
            tables.setdefault(name, []).append(dict(zip(c, vals)))
    return tables

def mdb_source(path):
    """Access databases need mdbtools (mdb-tables / mdb-export) on PATH."""
    if not shutil.which('mdb-tables'): return None
    names = subprocess.run(['mdb-tables', '-1', path], capture_output=True, text=True).stdout.split()
    t = {}
    for n in names:
        out = subprocess.run(['mdb-export', path, n], capture_output=True, text=True).stdout
        t[n] = list(csv.DictReader(io.StringIO(out)))
    return MemSource(os.path.basename(path), t)

def open_sources(path, depth=0):
    """-> (sources, problems). Zips and gzip files are opened and searched."""
    src, bad = [], []; low = path.lower()
    try:
        with open(path, 'rb') as f: head = f.read(16)
        if head.startswith(b'SQLite format 3'): src.append(SqliteSource(path))
        elif low.endswith('.zip') and depth < 3:
            d = path + '_x'; os.makedirs(d, exist_ok=True)
            with zipfile.ZipFile(path) as z:
                for n in z.namelist():
                    if n.endswith('/') or '..' in n.replace('\\', '/').split('/'): continue
                    target = os.path.join(d, n.replace('/', '__').replace('\\', '__')); open(target, 'wb').write(z.read(n))
                    s, b = open_sources(target, depth + 1); src += s; bad += b
        elif low.endswith('.gz') and depth < 3:
            target = path[:-3] + '.unz'; open(target, 'wb').write(gzip.open(path).read()); s, b = open_sources(target, depth + 1); src += s; bad += b
        elif low.endswith(('.mdb', '.accdb')):
            s = mdb_source(path); (src.append(s) if s else bad.append((path, 'Access database: install mdbtools or export the tables to CSV from e-clinic/Access')))
        elif low.endswith('.sql'): src.append(MemSource(os.path.basename(path), read_sql_dump(open(path, 'rb').read().decode('utf-8', 'replace'))))
        elif low.endswith('.csv'): src.append(MemSource(os.path.basename(path), {os.path.basename(path): read_csv(path)}))
        elif low.endswith('.json'):
            j = json.load(open(path, encoding='utf-8-sig')); j = j if isinstance(j, dict) else {os.path.basename(path): j}
            src.append(MemSource(os.path.basename(path), {k: v for k, v in j.items() if isinstance(v, list) and v and isinstance(v[0], dict)}))
        elif low.endswith('.bak'): bad.append((path, 'SQL Server backup: restore it into SQL Server first, then use the "sql" mode'))
        else: bad.append((path, 'unknown format'))
    except Exception as e:  # noqa
        bad.append((path, 'cannot read: %s' % e))
    return src, bad

# ------------------------------------------------------------------ SQL Server (optional)
def _odbc(server, user, password, database=None, port=1433, windows=False, timeout=20):
    """pyodbc connection. `server` may be a named instance (localhost\\MORABSQLE: no port then). windows=True -> Windows authentication."""
    import pyodbc  # noqa  (optional dependency)
    srv = server if '\\' in server else '%s,%d' % (server, port); last = None
    for drv in ('ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server', 'SQL Server Native Client 11.0', 'SQL Server'):
        cs = 'DRIVER={%s};SERVER=%s;%sTrustServerCertificate=yes;Encrypt=no;ApplicationIntent=ReadOnly;' % (drv, srv, ('DATABASE=%s;' % database) if database else '')
        cs += 'Trusted_Connection=yes;' if windows else 'UID=%s;PWD=%s;' % (user, password)
        try: return pyodbc.connect(cs, timeout=timeout)
        except Exception as e: last = e
    raise ConnectionError('cannot connect to SQL Server (%s). Is pyodbc + an ODBC driver installed? %s' % (server, last))

class MssqlSource(Source):
    """read-only: only SELECT statements are ever sent."""
    def __init__(self, server, user, password, database, port=1433, windows=False):
        self.db = _odbc(server, user, password, database, port, windows); self.name = database
    def tables(self): return [r[0] for r in self.db.cursor().execute("SELECT TABLE_SCHEMA+'.'+TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE='BASE TABLE' ORDER BY 1")]
    def columns(self, t):
        s, n = t.split('.', 1); return [r[0] for r in self.db.cursor().execute('SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION', s, n)]
    def rows(self, t, limit=None):
        s, n = t.split('.', 1); cols = self.columns(t); cur = self.db.cursor().execute('SELECT %s* FROM [%s].[%s]' % ('TOP %d ' % limit if limit else '', s, n))
        for r in cur: yield dict(zip(cols, r))
    def close(self): self.db.close()

def mssql_databases(server, user, password, port=1433, windows=False):
    c = _odbc(server, user, password, None, port, windows)
    try: return [r[0] for r in c.cursor().execute("SELECT name FROM sys.databases WHERE name NOT IN ('master','tempdb','model','msdb') AND state=0 ORDER BY name")]
    finally: c.close()

# ------------------------------------------------------------------ finding patients and visits
NAME = re.compile(r'(full_?name|patient_?name|pat_?name|^name$|^p?_?name$|اسم|الاسم)', re.I)
PHONE = re.compile(r'(phone|mobile|tel|cell|whats|هاتف|موبايل|رقم_?الهاتف)', re.I)
PID = re.compile(r'^(patient_?id|pat_?id|pid|patient_?code|patient_?no|file_?no|رقم_?المريض)$', re.I)
IDCOL = re.compile(r'^(id|patient_?id|pat_?id|pid|code|file_?no|patient_?no|رقم)$', re.I)
DATE = re.compile(r'(date|day|visit|appoint|booking|time|تاريخ|موعد|زيارة)', re.I)
PTABLE = re.compile(r'(patient|pat$|client|person|customer|مريض|مرضى|مراجع)', re.I)
VTABLE = re.compile(r'(visit|appoint|booking|session|reserv|encounter|consult|queue|زيارة|موعد|حجز|كشف|جلسة)', re.I)
AGE = re.compile(r'^(age|العمر)$', re.I); BIRTH = re.compile(r'(birth|dob|ميلاد)', re.I); GENDER = re.compile(r'(gender|sex|جنس)', re.I); ADDR = re.compile(r'(address|city|area|عنوان|منطقة)', re.I)

def first(cols, rx): return next((c for c in cols if rx.search(str(c))), None)

def find_patient_table(src):
    best = (0, None)
    for t in src.tables():
        cols = src.columns(t); nm, ph = first(cols, NAME), first(cols, PHONE)
        if not nm: continue
        score = 2 + (3 if ph else 0) + (4 if PTABLE.search(t) else 0) - (3 if VTABLE.search(t) else 0)
        try: score += min(3, sum(1 for _ in src.rows(t, 50)) / 25)
        except Exception: pass
        if score > best[0]: best = (score, t)
    return best[1]

def find_visit_tables(src, ptable):
    out = []
    for t in src.tables():
        if t == ptable: continue
        cols = src.columns(t)
        if first(cols, PID) and first(cols, DATE): out.append(t)
        elif VTABLE.search(t) and first(cols, DATE) and any(IDCOL.search(c) is None and re.search(r'patient|pat|pid|مريض', c, re.I) for c in cols): out.append(t)
    return out

def s(v):
    if v is None: return ''
    if isinstance(v, bytes): return v.decode('utf-8', 'replace')
    if isinstance(v, datetime): return v.isoformat(sep=' ')
    return str(v).strip()

def extract(src):
    pt = find_patient_table(src)
    if not pt: return [], [], {'patient_table': None, 'visit_tables': []}
    pc = src.columns(pt); name = first(pc, NAME); ph = [c for c in pc if PHONE.search(c)][:2]; idc = first(pc, IDCOL); age = first(pc, AGE); birth = first(pc, BIRTH); gen = first(pc, GENDER); addr = first(pc, ADDR)
    patients = []
    for r in src.rows(pt):
        nm = s(r.get(name))
        if not nm: continue
        p = {'ext_ref': s(r.get(idc)) if idc else '', 'name': nm, 'age': s(r.get(age)) if age else '', 'birth': s(r.get(birth)) if birth else '', 'gender': s(r.get(gen)) if gen else '',
             'phone': s(r.get(ph[0])) if ph else '', 'phone2': s(r.get(ph[1])) if len(ph) > 1 else '', 'address': s(r.get(addr)) if addr else ''}
        p['raw'] = {k: s(v)[:200] for k, v in r.items()}; patients.append(p)
    visits, vts = [], find_visit_tables(src, pt)
    for vt in vts:
        vc = src.columns(vt); pidc = first(vc, PID) or next((c for c in vc if re.search(r'patient|pat|pid|مريض', c, re.I)), None); dc = [c for c in vc if DATE.search(c)]
        for r in src.rows(vt):
            if not s(r.get(pidc)): continue
            visits.append({'patient_ref': s(r.get(pidc)), 'date': s(r.get(dc[0])), 'source_table': vt, 'raw': {k: s(v)[:300] for k, v in r.items()}})
    return patients, visits, {'patient_table': pt, 'patient_columns': pc, 'visit_tables': vts}

def schema_report(sources):
    rep = []
    for src in sources:
        tb = []
        for t in src.tables():
            try: n = sum(1 for _ in src.rows(t))
            except Exception: n = -1
            tb.append({'table': t, 'columns': src.columns(t), 'rows': n})
        rep.append({'source': src.name, 'tables': tb})
    return rep

def write_outputs(sources, out, dump_all=False):
    os.makedirs(out, exist_ok=True); patients, visits, picks = [], [], []
    for src in sources:
        p, v, pick = extract(src); picks.append({'source': src.name, **pick}); patients += p; visits += v
    seen = {}; merged = []                                   # the same patient can be in several files: keep one per (id, name)
    for p in patients:
        k = (p['ext_ref'], p['name'])
        if k not in seen: seen[k] = p; merged.append(p)
    with open(os.path.join(out, 'eclinic-export.json'), 'w', encoding='utf-8') as f: json.dump({'patients': merged, 'visits': visits, 'exported_at': datetime.now().isoformat(timespec='seconds')}, f, ensure_ascii=False, indent=1)
    cols = ['ext_ref', 'name', 'age', 'birth', 'gender', 'phone', 'phone2', 'address']
    with open(os.path.join(out, 'patients.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f); w.writerow(cols); [w.writerow([p[c] for c in cols]) for p in merged]
    with open(os.path.join(out, 'visits.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f); w.writerow(['patient_ref', 'date', 'source_table']); [w.writerow([v['patient_ref'], v['date'], v['source_table']]) for v in visits]
    rep = {'picked': picks, 'schema': schema_report(sources), 'counts': {'patients': len(merged), 'visits': len(visits)}}
    with open(os.path.join(out, 'schema-report.json'), 'w', encoding='utf-8') as f: json.dump(rep, f, ensure_ascii=False, indent=1)
    if dump_all:
        d = os.path.join(out, 'tables'); os.makedirs(d, exist_ok=True)
        for src in sources:
            for t in src.tables():
                with open(os.path.join(d, re.sub(r'[^\w؀-ۿ.-]+', '_', src.name + '__' + t) + '.csv'), 'w', encoding='utf-8-sig', newline='') as f:
                    cols_ = src.columns(t); w = csv.writer(f); w.writerow(cols_); [w.writerow([s(r.get(c)) for c in cols_]) for r in src.rows(t)]
    return rep

def export_local(folder, out, dump_all=False):
    sources, bad = [], []
    for root, _, files in os.walk(folder):
        for fn in sorted(files):
            if fn.endswith(('.txt', '.unz')) or root.endswith('_x') and False: continue
            p = os.path.join(root, fn)
            if fn == 'server-files.txt': continue
            s_, b_ = open_sources(p); sources += s_; bad += b_
    for p, why in bad: log('  skipped %s: %s' % (os.path.basename(p), why))
    rep = write_outputs(sources, out, dump_all)
    for src in sources: src.close()
    log('patients: %d   visits: %d   -> %s' % (rep['counts']['patients'], rep['counts']['visits'], os.path.abspath(out)))
    if bad: rep['skipped'] = [{'file': os.path.basename(p), 'why': w} for p, w in bad]
    return rep

# ------------------------------------------------------------------ command line / window
def main(argv=None):
    ap = argparse.ArgumentParser(description='CareDesk e-clinic export tool'); sub = ap.add_subparsers(dest='cmd')
    for n in ('scan', 'sql'):
        p = sub.add_parser(n); p.add_argument('--host', required=True); p.add_argument('--user', required=(n == 'scan')); p.add_argument('--windows-auth', action='store_true'); p.add_argument('--port', type=int, default=21 if n == 'scan' else 1433)
        p.add_argument('--tls', choices=['auto', 'tls', 'plain'], default='auto'); p.add_argument('--work', default='work'); p.add_argument('--out', default='caredesk-export'); p.add_argument('--database'); p.add_argument('--dump-all', action='store_true')
    e = sub.add_parser('export'); e.add_argument('--local', default='work'); e.add_argument('--out', default='caredesk-export'); e.add_argument('--dump-all', action='store_true')
    a = ap.parse_args(argv)
    if not a.cmd:
        try: return gui()
        except ImportError: a = ap.parse_args(['scan', '--host', input('FTP host: ').strip(), '--user', input('User: ').strip()])
    if a.cmd == 'export': export_local(a.local, a.out, a.dump_all); return 0
    pw = '' if getattr(a, 'windows_auth', False) else os.environ.get('ECLINIC_PASSWORD') or getpass.getpass('Password: ')
    if a.cmd == 'scan':
        scan(a.host, a.user, pw, a.port, a.tls, a.work); export_local(a.work, a.out, a.dump_all); return 0
    dbs = [a.database] if a.database else mssql_databases(a.host, a.user, pw, a.port, a.windows_auth); log('databases: %s' % ', '.join(dbs)); srcs = [MssqlSource(a.host, a.user, pw, d, a.port, a.windows_auth) for d in dbs]
    rep = write_outputs(srcs, a.out, a.dump_all); log('patients: %d   visits: %d   -> %s' % (rep['counts']['patients'], rep['counts']['visits'], os.path.abspath(a.out))); return 0

def gui():
    import threading, tkinter as tk
    from tkinter import ttk, filedialog, scrolledtext, messagebox
    root = tk.Tk(); root.title('CareDesk e-clinic export'); root.geometry('720x520')
    v = {k: tk.StringVar() for k in ('host', 'user', 'pw', 'out')}; v['out'].set(os.path.join(os.path.expanduser('~'), 'Desktop', 'caredesk-export')); tls = tk.StringVar(value='auto')
    frm = ttk.Frame(root, padding=10); frm.pack(fill='x')
    for i, (lab, k, show) in enumerate((('FTP address', 'host', ''), ('User name', 'user', ''), ('Password', 'pw', '*'), ('Output folder', 'out', ''))):
        ttk.Label(frm, text=lab).grid(row=i, column=0, sticky='w'); ttk.Entry(frm, textvariable=v[k], show=show, width=60).grid(row=i, column=1, sticky='we', pady=2)
    ttk.Button(frm, text='...', width=3, command=lambda: v['out'].set(filedialog.askdirectory() or v['out'].get())).grid(row=3, column=2)
    ttk.Combobox(frm, textvariable=tls, values=['auto', 'tls', 'plain'], width=8, state='readonly').grid(row=4, column=1, sticky='w'); ttk.Label(frm, text='FTP security').grid(row=4, column=0, sticky='w')
    box = scrolledtext.ScrolledText(root, height=18); box.pack(fill='both', expand=True, padx=10, pady=6)
    def say(m): box.insert('end', str(m) + '\n'); box.see('end')
    def run():
        global log
        log = lambda m: root.after(0, say, m)
        try:
            work = os.path.join(os.path.expanduser('~'), 'caredesk-eclinic-work'); shutil.rmtree(work, ignore_errors=True)
            scan(v['host'].get().strip(), v['user'].get().strip(), v['pw'].get(), 21, tls.get(), work); export_local(work, v['out'].get()); log('DONE. Give the folder "%s" to CareDesk (Settings > Import). Delete it afterwards: it contains patient data.' % v['out'].get())
        except Exception as e: log('ERROR: %s' % e)
        finally: root.after(0, lambda: btn.config(state='normal'))
    def go(): btn.config(state='disabled'); threading.Thread(target=run, daemon=True).start()
    btn = ttk.Button(root, text='Connect, find the data and export', command=go); btn.pack(pady=6)
    root.mainloop(); return 0

if __name__ == '__main__':
    sys.exit(main())
