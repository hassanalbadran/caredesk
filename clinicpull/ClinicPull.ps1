<#
 ClinicPull  (اداة سحب بيانات العيادة)
 أداة مستقلة بسيطة مثل CareDesk Doctor: تتصل بقاعدة بيانات العيادة (SQL Server) أو بسيرفر FTP، وتكتب ملفات CSV جاهزة لاستيرادها في CareDesk.
 - للقراءة فقط: تنفّذ SELECT فقط ولا تغيّر شيئاً في العيادة.
 - كلمات المرور تُكتب في كل مرة وتبقى في الذاكرة فقط؛ لا تُحفظ في ملف ولا في التقرير ولا في أي مكان.
 - الناتج: مجلد على سطح المكتب يحوي patients.csv (الاسم، الهاتف، العمر، الجنس، العنوان، تاريخ الميلاد) وتقرير الجداول بلا بيانات مرضى.
#>
$ErrorActionPreference = 'Continue'
if ([Threading.Thread]::CurrentThread.GetApartmentState() -ne 'STA') {
  Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-STA', '-WindowStyle', 'Hidden', '-File', ('"' + $PSCommandPath + '"'))
  exit
}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$script:OutDir = ''
$script:Tables = @()
$script:Cols = @{}
$script:FtpPath = '/'

# ---------------------------------------------------------------- helpers
function Say([string]$m) { $script:Log.AppendText(((Get-Date -Format 'HH:mm:ss') + '  ' + $m + [Environment]::NewLine)); $script:Log.SelectionStart = $script:Log.TextLength; $script:Log.ScrollToCaret(); [System.Windows.Forms.Application]::DoEvents() }
function OutFolder {
  if (-not $script:OutDir) {
    $script:OutDir = Join-Path ([Environment]::GetFolderPath('Desktop')) ('ClinicPull-' + (Get-Date -Format 'yyyyMMdd-HHmm'))
    New-Item -ItemType Directory -Force -Path $script:OutDir | Out-Null
  }
  return $script:OutDir
}
function Q([string]$n) { return '[' + ($n -replace '\]', ']]') + ']' }
function ConnStr([string]$db) {
  $s = $script:Server.Text.Trim()
  if ($script:Auth.SelectedIndex -eq 0) { return "Server=$s;Database=$db;Integrated Security=SSPI;TrustServerCertificate=True;Connect Timeout=8" }
  return "Server=$s;Database=$db;User ID=$($script:User.Text);Password=$($script:Pass.Text);TrustServerCertificate=True;Connect Timeout=8"
}
function SqlTable([string]$db, [string]$sql) {
  $cn = New-Object System.Data.SqlClient.SqlConnection (ConnStr $db)
  try {
    $cn.Open()
    $cmd = $cn.CreateCommand(); $cmd.CommandText = $sql; $cmd.CommandTimeout = 120
    $dt = New-Object System.Data.DataTable
    $ad = New-Object System.Data.SqlClient.SqlDataAdapter $cmd
    [void]$ad.Fill($dt)
    return , $dt
  } finally { $cn.Close() }
}
function CsvCell($v) {
  if ($v -eq $null -or $v -is [System.DBNull]) { return '' }
  $t = [string]$v
  if ($t -match '[",\r\n]') { return '"' + ($t -replace '"', '""') + '"' }
  return $t
}
function WriteCsv([string]$path, $cols, $rows) {
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.AppendLine((($cols | ForEach-Object { CsvCell $_ }) -join ','))
  foreach ($r in $rows) {
    $cells = @(); foreach ($c in $cols) { $cells += (CsvCell $r[$c]) }
    [void]$sb.AppendLine(($cells -join ','))
  }
  [System.IO.File]::WriteAllText($path, $sb.ToString(), (New-Object System.Text.UTF8Encoding($true)))
}
function Pick($names, [string[]]$patterns) { # first column matching the patterns, in order of preference
  foreach ($p in $patterns) { foreach ($n in $names) { if ($n -match $p) { return $n } } }
  return $null
}
function GuessMap($names) {
  $m = [ordered]@{}
  $m['name'] = Pick $names @('^(full_?name|patient_?name|p_?name|pat_?name)$', '^name$', 'full.?name', 'name', 'اسم')
  $m['phone'] = Pick $names @('^(mobile|phone|tel|cell)$', 'mobile', 'phone', 'tel', 'cell', 'هاتف', 'موبايل', 'جوال')
  $m['age'] = Pick $names @('^age$', 'age', 'عمر')
  $m['gender'] = Pick $names @('^(gender|sex)$', 'gender', 'sex', 'جنس')
  $m['address'] = Pick $names @('^address$', 'address', 'addr', 'عنوان')
  $m['birthdate'] = Pick $names @('birth', 'dob', 'ميلاد')
  return $m
}
function ScoreTable($t) { # how much a table looks like the patients table
  $score = 0; $n = $t.Name.ToLower()
  if ($n -match 'patient|pat_|^pat$|client|customer|person|مريض') { $score += 5 }
  $cols = $script:Cols[$t.Name]; if (-not $cols) { return $score }
  $m = GuessMap $cols
  if ($m['name']) { $score += 3 }; if ($m['phone']) { $score += 3 }; if ($m['age'] -or $m['birthdate']) { $score += 1 }
  if ($t.Rows -gt 20) { $score += 1 }
  return $score
}

# ---------------------------------------------------------------- SQL actions
function DoConnect {
  try {
    $script:Dbs.Items.Clear()
    Say 'جارٍ الاتصال...'
    $dt = SqlTable 'master' "SELECT name FROM sys.databases WHERE database_id > 4 AND state = 0 ORDER BY name"
    foreach ($r in $dt.Rows) { [void]$script:Dbs.Items.Add([string]$r['name']) }
    if ($script:Dbs.Items.Count -gt 0) { $script:Dbs.SelectedIndex = 0 }
    Say ('تم الاتصال. عدد القواعد: ' + $script:Dbs.Items.Count)
  } catch { Say ('تعذر الاتصال: ' + $_.Exception.Message) }
}
function DoScan {
  if (-not $script:Dbs.SelectedItem) { Say 'اختر قاعدة البيانات أولاً.'; return }
  $db = [string]$script:Dbs.SelectedItem
  try {
    $script:List.Items.Clear(); $script:Tables = @(); $script:Cols = @{}
    Say ('فحص جداول ' + $db + ' ...')
    $cols = SqlTable $db "SELECT TABLE_SCHEMA + '.' + TABLE_NAME AS t, COLUMN_NAME AS c FROM INFORMATION_SCHEMA.COLUMNS ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION"
    foreach ($r in $cols.Rows) { $k = [string]$r['t']; if (-not $script:Cols.ContainsKey($k)) { $script:Cols[$k] = @() }; $script:Cols[$k] += [string]$r['c'] }
    $cnt = SqlTable $db "SELECT s.name + '.' + t.name AS t, SUM(p.rows) AS n FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0,1) GROUP BY s.name, t.name"
    $rows = @{}; foreach ($r in $cnt.Rows) { $rows[[string]$r['t']] = [int64]$r['n'] }
    foreach ($k in $script:Cols.Keys) { $n = 0; if ($rows.ContainsKey($k)) { $n = $rows[$k] }; $script:Tables += [pscustomobject]@{ Name = $k; Rows = $n } }
    $best = $null; $bestScore = -1
    foreach ($t in ($script:Tables | Sort-Object Name)) {
      $sc = ScoreTable $t
      $it = New-Object System.Windows.Forms.ListViewItem ([string]$t.Name)
      [void]$it.SubItems.Add([string]$t.Rows); [void]$it.SubItems.Add(([string]($script:Cols[$t.Name] | Select-Object -First 8) -replace ' ', ', '))
      $it.Tag = $t.Name; [void]$script:List.Items.Add($it)
      if ($sc -gt $bestScore) { $bestScore = $sc; $best = $it }
    }
    if ($best -and $bestScore -ge 6) { $best.Selected = $true; $best.EnsureVisible(); Say ('أرجح جدول للمرضى: ' + $best.Text + ' — راجعه ثم اضغط «تصدير المرضى».') }
    else { Say 'لم أتعرف على جدول المرضى تلقائياً. اختره من القائمة (الجدول الذي فيه الاسم والهاتف).' }
    # schema report: names and counts only, no patient data
    $rep = @{ database = $db; tables = @($script:Tables | ForEach-Object { @{ name = $_.Name; rows = $_.Rows; columns = $script:Cols[$_.Name] } }) }
    [System.IO.File]::WriteAllText((Join-Path (OutFolder) 'schema-report.json'), ($rep | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($true)))
  } catch { Say ('تعذر الفحص: ' + $_.Exception.Message) }
}
function DoExportPatients {
  if ($script:List.SelectedItems.Count -eq 0) { Say 'اختر جدول المرضى من القائمة.'; return }
  $db = [string]$script:Dbs.SelectedItem; $name = [string]$script:List.SelectedItems[0].Tag
  try {
    $parts = $name.Split('.', 2); $full = (Q $parts[0]) + '.' + (Q $parts[1])
    Say ('قراءة ' + $name + ' ...')
    $dt = SqlTable $db ("SELECT TOP 200000 * FROM " + $full)
    $names = @(); foreach ($c in $dt.Columns) { $names += $c.ColumnName }
    $map = GuessMap $names
    if (-not $map['name']) { Say 'لم أجد عمود الاسم في هذا الجدول. اختر جدولاً آخر.'; return }
    $out = New-Object System.Data.DataTable
    foreach ($k in $map.Keys) { if ($map[$k]) { [void]$out.Columns.Add($k) } }
    foreach ($r in $dt.Rows) {
      $nr = $out.NewRow()
      foreach ($k in $map.Keys) { if ($map[$k]) { $v = $r[$map[$k]]; if ($v -is [datetime]) { $v = $v.ToString('yyyy-MM-dd') }; $nr[$k] = $v } }
      if ([string]$nr['name']) { $out.Rows.Add($nr) }
    }
    $cols = @(); foreach ($c in $out.Columns) { $cols += $c.ColumnName }
    $path = Join-Path (OutFolder) 'patients.csv'
    WriteCsv $path $cols $out.Rows
    $used = ($map.Keys | Where-Object { $map[$_] } | ForEach-Object { $_ + '=' + $map[$_] }) -join '، '
    Say ('تم: ' + $out.Rows.Count + ' مريضاً في patients.csv  (' + $used + ')')
    Say 'في CareDesk: الإعدادات ← استيراد الأسماء ← اختر patients.csv. احذف المجلد بعد الاستيراد لأنه يحوي بيانات مرضى.'
    Start-Process explorer.exe (OutFolder)
  } catch { Say ('تعذر التصدير: ' + $_.Exception.Message) }
}
function DoExportAll {
  if (-not $script:Dbs.SelectedItem) { Say 'اختر قاعدة البيانات أولاً.'; return }
  $db = [string]$script:Dbs.SelectedItem
  if ([System.Windows.Forms.MessageBox]::Show('سيُصدَّر كل جدول إلى ملف CSV (حتى 200000 صف لكل جدول). تحوي الملفات بيانات المرضى. متابعة؟', 'ClinicPull', 'YesNo', 'Question') -ne 'Yes') { return }
  try {
    $dir = Join-Path (OutFolder) 'all-tables'; New-Item -ItemType Directory -Force -Path $dir | Out-Null; $n = 0
    foreach ($t in ($script:Tables | Where-Object { $_.Rows -gt 0 })) {
      $parts = $t.Name.Split('.', 2); $dt = SqlTable $db ("SELECT TOP 200000 * FROM " + (Q $parts[0]) + '.' + (Q $parts[1]))
      $cols = @(); foreach ($c in $dt.Columns) { $cols += $c.ColumnName }
      WriteCsv (Join-Path $dir (($t.Name -replace '[^\w\.-]', '_') + '.csv')) $cols $dt.Rows; $n++; Say ('  ' + $t.Name + ' (' + $dt.Rows.Count + ')')
    }
    Say ('تم تصدير ' + $n + ' جدولاً.'); Start-Process explorer.exe (OutFolder)
  } catch { Say ('تعذر التصدير: ' + $_.Exception.Message) }
}

# ---------------------------------------------------------------- FTP actions
function FtpReq([string]$path, [string]$method) {
  $h = $script:FtpHost.Text.Trim(); $u = 'ftp://' + $h + ':' + $script:FtpPort.Text.Trim() + $path
  $rq = [System.Net.FtpWebRequest]::Create($u); $rq.Method = $method
  $rq.Credentials = New-Object System.Net.NetworkCredential($script:FtpUser.Text, $script:FtpPass.Text)
  $rq.UsePassive = $true; $rq.UseBinary = $true; $rq.Timeout = 15000
  return $rq
}
function DoFtpList {
  try {
    $script:FtpFiles.Items.Clear(); Say ('عرض ' + $script:FtpPath + ' ...')
    $rs = (FtpReq $script:FtpPath ([System.Net.WebRequestMethods+Ftp]::ListDirectory)).GetResponse()
    $rd = New-Object System.IO.StreamReader($rs.GetResponseStream()); $txt = $rd.ReadToEnd(); $rd.Close(); $rs.Close()
    if ($script:FtpPath -ne '/') { [void]$script:FtpFiles.Items.Add('..') }
    foreach ($l in ($txt -split "`r?`n")) { if ($l.Trim()) { [void]$script:FtpFiles.Items.Add($l.Trim()) } }
    Say ('الملفات: ' + $script:FtpFiles.Items.Count)
  } catch { Say ('تعذر الاتصال بـ FTP: ' + $_.Exception.Message) }
}
function DoFtpOpen {
  $sel = [string]$script:FtpFiles.SelectedItem; if (-not $sel) { return }
  if ($sel -eq '..') { $p = $script:FtpPath.TrimEnd('/'); $i = $p.LastIndexOf('/'); $script:FtpPath = if ($i -le 0) { '/' } else { $p.Substring(0, $i + 1) }; DoFtpList; return }
  $leaf = $sel.Split('/')[-1]
  if ($leaf -notmatch '\.[A-Za-z0-9]{1,5}$') { $script:FtpPath = ($script:FtpPath.TrimEnd('/') + '/' + $leaf + '/'); DoFtpList }
}
function DoFtpDownload {
  if ($script:FtpFiles.SelectedItems.Count -eq 0) { Say 'اختر ملفاً أو أكثر من القائمة.'; return }
  try {
    $dir = Join-Path (OutFolder) 'ftp-files'; New-Item -ItemType Directory -Force -Path $dir | Out-Null
    foreach ($sel in $script:FtpFiles.SelectedItems) {
      $leaf = ([string]$sel).Split('/')[-1]; if ($leaf -eq '..') { continue }
      $rs = (FtpReq ($script:FtpPath.TrimEnd('/') + '/' + $leaf) ([System.Net.WebRequestMethods+Ftp]::DownloadFile)).GetResponse()
      $fs = [System.IO.File]::Create((Join-Path $dir $leaf)); $rs.GetResponseStream().CopyTo($fs); $fs.Close(); $rs.Close(); Say ('نُزّل: ' + $leaf)
    }
    Say 'تم. إن كانت الملفات CSV أو SQLite فاستوردها من CareDesk. ملفات .bak تحتاج استعادة على SQL Server أولاً (استعمل تبويب SQL على الجهاز نفسه).'
    Start-Process explorer.exe (OutFolder)
  } catch { Say ('تعذر التنزيل: ' + $_.Exception.Message) }
}

# ---------------------------------------------------------------- UI
function Lbl([string]$t, $x, $y, $w = 120) { $l = New-Object System.Windows.Forms.Label; $l.Text = $t; $l.Left = $x; $l.Top = $y + 4; $l.Width = $w; $l.AutoSize = $false; $l.TextAlign = 'MiddleRight'; return $l }
function Btn([string]$t, $x, $y, $w, [scriptblock]$a) { $b = New-Object System.Windows.Forms.Button; $b.Text = $t; $b.Left = $x; $b.Top = $y; $b.Width = $w; $b.Height = 30; $b.FlatStyle = 'Flat'; $b.BackColor = [System.Drawing.ColorTranslator]::FromHtml('#235347'); $b.ForeColor = [System.Drawing.Color]::White; $b.Add_Click($a); return $b }

$f = New-Object System.Windows.Forms.Form
$f.Text = 'ClinicPull — سحب بيانات العيادة'; $f.Width = 760; $f.Height = 640; $f.StartPosition = 'CenterScreen'
$f.RightToLeft = 'Yes'; $f.RightToLeftLayout = $true; $f.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$f.BackColor = [System.Drawing.ColorTranslator]::FromHtml('#EEF7F0'); $f.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#0B2B26')

$tabs = New-Object System.Windows.Forms.TabControl; $tabs.Left = 10; $tabs.Top = 10; $tabs.Width = 725; $tabs.Height = 440
$t1 = New-Object System.Windows.Forms.TabPage; $t1.Text = 'SQL Server (مباشر)'
$t2 = New-Object System.Windows.Forms.TabPage; $t2.Text = 'FTP (تنزيل ملفات)'
$tabs.TabPages.Add($t1); $tabs.TabPages.Add($t2)

# --- SQL tab
$script:Server = New-Object System.Windows.Forms.TextBox; $script:Server.Left = 330; $script:Server.Top = 12; $script:Server.Width = 260; $script:Server.Text = 'localhost\MORABSQLE'; $script:Server.RightToLeft = 'No'
$script:Auth = New-Object System.Windows.Forms.ComboBox; $script:Auth.Left = 330; $script:Auth.Top = 44; $script:Auth.Width = 260; $script:Auth.DropDownStyle = 'DropDownList'; [void]$script:Auth.Items.Add('حساب ويندوز الحالي (الأسهل)'); [void]$script:Auth.Items.Add('اسم مستخدم وكلمة مرور SQL'); $script:Auth.SelectedIndex = 0
$script:User = New-Object System.Windows.Forms.TextBox; $script:User.Left = 330; $script:User.Top = 76; $script:User.Width = 125; $script:User.RightToLeft = 'No'; $script:User.Enabled = $false
$script:Pass = New-Object System.Windows.Forms.TextBox; $script:Pass.Left = 465; $script:Pass.Top = 76; $script:Pass.Width = 125; $script:Pass.UseSystemPasswordChar = $true; $script:Pass.RightToLeft = 'No'; $script:Pass.Enabled = $false
$script:Auth.Add_SelectedIndexChanged({ $on = ($script:Auth.SelectedIndex -eq 1); $script:User.Enabled = $on; $script:Pass.Enabled = $on })
$script:Dbs = New-Object System.Windows.Forms.ComboBox; $script:Dbs.Left = 330; $script:Dbs.Top = 108; $script:Dbs.Width = 260; $script:Dbs.DropDownStyle = 'DropDownList'
$script:List = New-Object System.Windows.Forms.ListView; $script:List.Left = 10; $script:List.Top = 146; $script:List.Width = 690; $script:List.Height = 250; $script:List.View = 'Details'; $script:List.FullRowSelect = $true; $script:List.MultiSelect = $false; $script:List.RightToLeft = 'No'; $script:List.RightToLeftLayout = $false
[void]$script:List.Columns.Add('الجدول', 220); [void]$script:List.Columns.Add('الصفوف', 80); [void]$script:List.Columns.Add('أعمدة', 370)
$t1.Controls.AddRange(@(
  (Lbl 'السيرفر / النسخة' 595 12 100), $script:Server, (Lbl 'الدخول' 595 44 100), $script:Auth, (Lbl 'المستخدم / السر' 595 76 100), $script:User, $script:Pass, (Lbl 'قاعدة البيانات' 595 108 100), $script:Dbs,
  (Btn '١. اتصال' 230 10 90 { DoConnect }), (Btn '٢. فحص الجداول' 230 44 90 { DoScan }), (Btn '٣. تصدير المرضى' 110 10 115 { DoExportPatients }), (Btn 'تصدير كل الجداول' 110 44 115 { DoExportAll }), $script:List))

# --- FTP tab
$script:FtpHost = New-Object System.Windows.Forms.TextBox; $script:FtpHost.Left = 330; $script:FtpHost.Top = 12; $script:FtpHost.Width = 260; $script:FtpHost.RightToLeft = 'No'
$script:FtpPort = New-Object System.Windows.Forms.TextBox; $script:FtpPort.Left = 230; $script:FtpPort.Top = 12; $script:FtpPort.Width = 60; $script:FtpPort.Text = '21'; $script:FtpPort.RightToLeft = 'No'
$script:FtpUser = New-Object System.Windows.Forms.TextBox; $script:FtpUser.Left = 330; $script:FtpUser.Top = 44; $script:FtpUser.Width = 260; $script:FtpUser.RightToLeft = 'No'
$script:FtpPass = New-Object System.Windows.Forms.TextBox; $script:FtpPass.Left = 330; $script:FtpPass.Top = 76; $script:FtpPass.Width = 260; $script:FtpPass.UseSystemPasswordChar = $true; $script:FtpPass.RightToLeft = 'No'
$script:FtpFiles = New-Object System.Windows.Forms.ListBox; $script:FtpFiles.Left = 10; $script:FtpFiles.Top = 146; $script:FtpFiles.Width = 690; $script:FtpFiles.Height = 250; $script:FtpFiles.SelectionMode = 'MultiExtended'; $script:FtpFiles.RightToLeft = 'No'
$script:FtpFiles.Add_DoubleClick({ DoFtpOpen })
$t2.Controls.AddRange(@(
  (Lbl 'عنوان السيرفر' 595 12 100), $script:FtpHost, $script:FtpPort, (Lbl 'المستخدم' 595 44 100), $script:FtpUser, (Lbl 'كلمة المرور' 595 76 100), $script:FtpPass,
  (Btn 'عرض الملفات' 110 10 115 { $script:FtpPath = '/'; DoFtpList }), (Btn 'تنزيل المحدد' 110 44 115 { DoFtpDownload }), $script:FtpFiles,
  (Lbl 'انقر مرتين على مجلد لفتحه. كلمة المرور لا تُحفظ.' 10 112 580)))

$script:Log = New-Object System.Windows.Forms.TextBox; $script:Log.Left = 10; $script:Log.Top = 460; $script:Log.Width = 725; $script:Log.Height = 130; $script:Log.Multiline = $true; $script:Log.ReadOnly = $true; $script:Log.ScrollBars = 'Vertical'; $script:Log.RightToLeft = 'Yes'
$f.Controls.AddRange(@($tabs, $script:Log))
Say 'للقراءة فقط: لا يُغيَّر شيء في العيادة. اتصل ثم افحص ثم صدّر. الناتج على سطح المكتب.'
[void]$f.ShowDialog()
