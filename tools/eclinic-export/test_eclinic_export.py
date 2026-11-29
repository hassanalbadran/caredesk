import json, os, shutil, sqlite3, tempfile, unittest, zipfile, io
import eclinic_export as E

class FakeFTP:
    """tiny in-memory FTP server surface: mlsd/LIST/retrbinary."""
    def __init__(self, tree, mlsd=True): self.tree = tree; self.has_mlsd = mlsd
    def _dir(self, path):
        node = self.tree
        for p in [x for x in path.split('/') if x]: node = node[p]
        return node
    def mlsd(self, path, facts=None):
        if not self.has_mlsd: raise E.ftplib.error_perm('500 unknown command')
        yield '.', {'type': 'cdir'}
        for n, v in self._dir(path).items(): yield n, {'type': 'dir', 'size': '0'} if isinstance(v, dict) else {'type': 'file', 'size': str(len(v))}
    def retrlines(self, cmd, cb):
        path = cmd[5:] if len(cmd) > 5 else '/'
        for n, v in self._dir(path).items(): cb('11-28-26  10:00AM       <DIR>          %s' % n if isinstance(v, dict) else '11-28-26  10:00AM %15d %s' % (len(v), n))
    def retrbinary(self, cmd, cb):
        node = self.tree
        for p in [x for x in cmd[5:].split('/') if x]: node = node[p]
        cb(node)

def make_sqlite(path):
    db = sqlite3.connect(path)
    db.execute('CREATE TABLE tblPatients (PatientID INTEGER PRIMARY KEY, FullName TEXT, Mobile TEXT, Age INTEGER, Sex TEXT, Address TEXT)')
    db.execute('CREATE TABLE tblVisits (VisitID INTEGER PRIMARY KEY, PatientID INTEGER, VisitDate TEXT, Diagnosis TEXT, Fee INTEGER)')
    db.execute('CREATE TABLE settings (k TEXT, v TEXT)')
    db.executemany('INSERT INTO tblPatients VALUES (?,?,?,?,?,?)', [(1, 'علي حسن', '07701234567', 30, 'M', 'الحلة'), (2, 'سارة أحمد', '07801112222', 25, 'F', 'النجف'), (3, '', '0', 1, 'M', '')])
    db.executemany('INSERT INTO tblVisits VALUES (?,?,?,?,?)', [(1, 1, '2026-11-01', 'disc', 25000), (2, 1, '2026-11-08', 'disc', 25000), (3, 2, '2026-11-02', 'knee', 30000)])
    db.commit(); db.close()

class T(unittest.TestCase):
    def test_list_parsers(self):
        self.assertEqual(E.parse_list_line('11-28-26  10:00AM       <DIR>          backups'), ('backups', True, 0))
        self.assertEqual(E.parse_list_line('11-28-2026 10:00AM            12345 data.sqlite'), ('data.sqlite', False, 12345))
        self.assertEqual(E.parse_list_line('-rw-r--r--   1 user group 2048 Nov 28 10:00 a b.db'), ('a b.db', False, 2048))
        self.assertIsNone(E.parse_list_line('total 5'))

    def test_walk_and_candidates_both_listing_styles(self):
        tree = {'db': {'clinic.sqlite': b'x' * 100, 'photos': {'a.jpg': b'j'}}, 'readme.txt': b't', 'old.zip': b'z' * 10}
        for mlsd in (True, False):
            es = E.walk(FakeFTP(tree, mlsd)); paths = {e['path'] for e in es}
            self.assertIn('/db/clinic.sqlite', paths); self.assertIn('/db/photos/a.jpg', paths)
            self.assertEqual({e['path'] for e in E.candidates(es)}, {'/db/clinic.sqlite', '/old.zip'})

    def test_extract_patients_and_visits_from_sqlite_zip(self):
        d = tempfile.mkdtemp(); work = os.path.join(d, 'work'); os.makedirs(work)
        make_sqlite(os.path.join(d, 'c.sqlite')); z = zipfile.ZipFile(os.path.join(work, 'backup.zip'), 'w'); z.write(os.path.join(d, 'c.sqlite'), 'inner/clinic.sqlite'); z.close()
        out = os.path.join(d, 'out'); rep = E.export_local(work, out)
        j = json.load(open(os.path.join(out, 'eclinic-export.json'), encoding='utf-8'))
        self.assertEqual([p['name'] for p in j['patients']], ['علي حسن', 'سارة أحمد']); self.assertEqual(j['patients'][0]['phone'], '07701234567'); self.assertEqual(j['patients'][0]['ext_ref'], '1')
        self.assertEqual(len(j['visits']), 3); self.assertEqual(j['visits'][0]['patient_ref'], '1'); self.assertEqual(rep['picked'][0]['patient_table'], 'tblPatients')
        sch = open(os.path.join(out, 'schema-report.json'), encoding='utf-8').read(); self.assertNotIn('علي حسن', sch)   # the schema report never carries patient data
        self.assertTrue(open(os.path.join(out, 'patients.csv'), encoding='utf-8-sig').read().startswith('ext_ref,name'))
        shutil.rmtree(d)

    def test_sql_dump_and_csv(self):
        d = tempfile.mkdtemp()
        open(os.path.join(d, 'dump.sql'), 'w', encoding='utf-8').write("INSERT INTO `patients` (`id`,`name`,`phone`) VALUES (1,'O''Brien, Jo','0770'),(2,'Sara',NULL);\nINSERT INTO `visits` (`patient_id`,`visit_date`) VALUES (1,'2026-01-01');\n")
        open(os.path.join(d, 'p.csv'), 'w', encoding='utf-8-sig').write('name;mobile\nAli;0771\n')
        rep = E.export_local(d, os.path.join(d, 'out')); j = json.load(open(os.path.join(d, 'out', 'eclinic-export.json'), encoding='utf-8'))
        names = sorted(p['name'] for p in j['patients']); self.assertEqual(names, ['Ali', "O'Brien, Jo", 'Sara']); self.assertEqual(len(j['visits']), 1)
        shutil.rmtree(d)

    def test_scan_downloads_candidates_only(self):
        tree = {'db': {'clinic.sqlite': open(os.devnull, 'rb').read() or b'SQLite format 3\x00' + b'0' * 100}, 'big.txt': b'x'}
        d = tempfile.mkdtemp(); ftp = FakeFTP(tree)
        got = E.download(ftp, E.candidates(E.walk(ftp)), d); self.assertEqual(len(got), 1); self.assertTrue(got[0].endswith('db__clinic.sqlite')); shutil.rmtree(d)

    def test_unreadable_formats_are_reported_not_fatal(self):
        d = tempfile.mkdtemp(); open(os.path.join(d, 'x.bak'), 'wb').write(b'MSSQL'); open(os.path.join(d, 'y.mdb'), 'wb').write(b'Jet')
        rep = E.export_local(d, os.path.join(d, 'o')); self.assertEqual(rep['counts']['patients'], 0); self.assertEqual(len(rep['skipped']), 2); shutil.rmtree(d)

if __name__ == '__main__': unittest.main()

class FakePyodbc:
    """records the connection string; behaves like an empty server."""
    seen = []
    class _C:
        def cursor(self): return self
        def execute(self, *a): return iter([('db1',)])
        def close(self): pass
    def connect(self, cs, timeout=0): FakePyodbc.seen.append(cs); return FakePyodbc._C()

class T2(unittest.TestCase):
    def test_windows_auth_and_named_instance(self):
        import sys; sys.modules['pyodbc'] = FakePyodbc(); FakePyodbc.seen.clear()
        self.assertEqual(E.mssql_databases(r'localhost\MORABSQLE', None, '', windows=True), ['db1'])
        cs = FakePyodbc.seen[0]; self.assertIn(r'SERVER=localhost\MORABSQLE;', cs); self.assertIn('Trusted_Connection=yes', cs); self.assertNotIn('UID=', cs); self.assertNotIn(',1433', cs)
        FakePyodbc.seen.clear(); E.mssql_databases('10.0.0.5', 'sa', 'pw'); self.assertIn('SERVER=10.0.0.5,1433', FakePyodbc.seen[0]); self.assertIn('UID=sa;PWD=pw', FakePyodbc.seen[0])
