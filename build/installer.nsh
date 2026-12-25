; CareDesk installer extras (electron-builder `nsis.include`).
; Installs a second desktop + Start-menu shortcut for CareDesk Doctor (repair tool). The Doctor files are copied to $INSTDIR\Doctor by `extraFiles` in package.json.
; This file is UTF-8 WITH BOM (it holds Arabic text): keep the BOM.
!define DOCTOR_NAME "CareDesk Doctor"
!define DOCTOR_ARGS '-NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "$INSTDIR\Doctor\CareDeskDoctor.ps1"'

!define PULL_NAME "ClinicPull"
!define PULL_ARGS '-NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "$INSTDIR\Tools\ClinicPull\ClinicPull.ps1"'

; ================= update safety =================
; Opening CareDesk while it is being updated must never break the installation:
; 1) the installer closes the app itself and never gives up silently
; 2) a small hidden guard keeps closing any copy started while files are replaced
; 3) silent updates show a "please wait" window, and are re-run at the next sign-in if they were cut off
!define CD_RUNONCE "Software\Microsoft\Windows\CurrentVersion\RunOnce"

; close the app: politely first, then by force (nsProcess is built in: no PowerShell or cmd to be missing or blocked)
!macro cdCloseApp
  ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
  ${if} $R0 == 0
    ${nsProcess::CloseProcess} "${APP_EXECUTABLE_FILENAME}" $R0
    StrCpy $R1 0
    ${Do}
      Sleep 700
      ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
      ${if} $R0 != 0
        ${ExitDo}
      ${endIf}
      IntOp $R1 $R1 + 1
      ${if} $R1 > 2
        ${nsProcess::KillProcess} "${APP_EXECUTABLE_FILENAME}" $R0
      ${endIf}
      ${if} $R1 > 30
        ; no /SD on purpose: shown even in a silent install instead of failing quietly
        MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "أغلق برنامج CareDesk ثم اضغط موافق ليكتمل التحديث"
        StrCpy $R1 0
      ${endIf}
    ${Loop}
    Sleep 500
  ${endIf}
!macroend

!macro customCheckAppRunning
  !ifndef BUILD_UNINSTALLER
    ${if} ${Silent}
      ; two short lines (76 = top text of the small window): longer ones are cut off
      Banner::show /set 76 "جاري تحديث CareDesk" "لا تفتح البرنامج، انتظر"
      Banner::getWindow
      Pop $R0
      System::Call 'user32::SetWindowPos(p R0, p -1, i 0, i 0, i 0, i 0, i 3)'
      WriteRegStr HKCU "${CD_RUNONCE}" "CareDeskUpdate" '"$EXEPATH" /S --force-run /D=$INSTDIR'
    ${endIf}
  !endif
  !insertmacro cdCloseApp
  !ifndef BUILD_UNINSTALLER
    System::Call 'kernel32::GetCurrentProcessId() i .r0'
    Delete "$TEMP\caredesk-guard.hit"
    FileOpen $1 "$TEMP\caredesk-guard.flag" w
    FileClose $1
    FileOpen $1 "$TEMP\caredesk-guard.cmd" w
    FileWrite $1 '@echo off$\r$\n:loop$\r$\n'
    FileWrite $1 'if not exist "%TEMP%\caredesk-guard.flag" exit$\r$\n'
    ; plain "if errorlevel" lines on purpose: the same everywhere, no operator chaining around pipes
    FileWrite $1 'tasklist /fi "PID eq $0" /nh | find "$0" >nul$\r$\nif errorlevel 1 exit$\r$\n'
    FileWrite $1 'tasklist /fi "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /fi "USERNAME eq %USERNAME%" /nh | find /i "${APP_EXECUTABLE_FILENAME}" >nul$\r$\nif errorlevel 1 goto wait$\r$\n'
    FileWrite $1 'taskkill /f /im "${APP_EXECUTABLE_FILENAME}" /fi "USERNAME eq %USERNAME%" >nul 2>&1$\r$\ntype nul > "%TEMP%\caredesk-guard.hit"$\r$\n'
    FileWrite $1 ':wait$\r$\nping -n 2 127.0.0.1 >nul$\r$\ngoto loop$\r$\n'
    FileClose $1
    ExecShell "open" "$SYSDIR\cmd.exe" '/d /c "$TEMP\caredesk-guard.cmd"' SW_HIDE
  !endif
!macroend

; the old uninstaller could not finish: install over it rather than stop half way
!macro customUnInstallCheck
  ${if} $R0 != 0
    !insertmacro cdCloseApp
  ${endIf}
  ClearErrors
!macroend

!macro cdUpdateEnd
  Delete "$TEMP\caredesk-guard.flag"
  Sleep 1500
  ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  ${andIf} ${FileExists} "$INSTDIR\resources\app.asar"
    DeleteRegValue HKCU "${CD_RUNONCE}" "CareDeskUpdate"
    ; someone clicked the app while it was installing: open it for them now
    ${if} ${Silent}
    ${andIf} ${FileExists} "$TEMP\caredesk-guard.hit"
    ${andIfNot} ${isForceRun}
      Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
    ${endIf}
  ${endIf}
  Delete "$TEMP\caredesk-guard.hit"
  Delete "$TEMP\caredesk-guard.cmd"
  Banner::destroy
!macroend

!macro customInstall
  CreateShortCut "$SMPROGRAMS\${PULL_NAME}.lnk" "$WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" '${PULL_ARGS}' "$INSTDIR\Doctor\doctor.ico" 0 SW_SHOWMINIMIZED "" "Pull clinic data into CareDesk"
  CreateShortCut "$DESKTOP\${DOCTOR_NAME}.lnk" "$WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" '${DOCTOR_ARGS}' "$INSTDIR\Doctor\doctor.ico" 0 SW_SHOWMINIMIZED "" "CareDesk repair tool"
  CreateShortCut "$SMPROGRAMS\${DOCTOR_NAME}.lnk" "$WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" '${DOCTOR_ARGS}' "$INSTDIR\Doctor\doctor.ico" 0 SW_SHOWMINIMIZED "" "CareDesk repair tool"
  !insertmacro cdUpdateEnd
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\${PULL_NAME}.lnk"
  Delete "$DESKTOP\${DOCTOR_NAME}.lnk"
  Delete "$SMPROGRAMS\${DOCTOR_NAME}.lnk"
!macroend
