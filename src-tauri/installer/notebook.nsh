Var NotebookCliWasOwned

!macro NSIS_HOOK_PREINSTALL
  StrCpy $NotebookCliWasOwned 0
  ${DisableX64FSRedirection}
  SetRegView 64
  IfFileExists "$SYSDIR\notebook-cli.cmd" 0 notebook_preinstall_done
  ReadRegStr $0 HKLM "SOFTWARE\notebook\CLI" "InstallDir"
  StrCmp $0 "$INSTDIR" 0 notebook_cli_conflict
  IfFileExists "$INSTDIR\notebook-cli-system32.cmd" 0 notebook_cli_conflict
  nsExec::ExecToStack '"$SYSDIR\fc.exe" /b "$SYSDIR\notebook-cli.cmd" "$INSTDIR\notebook-cli-system32.cmd"'
  Pop $0
  Pop $1
  StrCmp $0 0 notebook_backup_owned
notebook_cli_conflict:
  SetRegView lastused
  ${EnableX64FSRedirection}
  MessageBox MB_OK|MB_ICONSTOP "System32 notebook-cli.cmd is not owned by this notebook installation. It was left unchanged."
  Abort
notebook_backup_owned:
  InitPluginsDir
  ClearErrors
  CopyFiles /SILENT "$INSTDIR\notebook-cli-system32.cmd" "$PLUGINSDIR\notebook-cli-system32.previous.cmd"
  IfErrors notebook_cli_conflict
  StrCpy $NotebookCliWasOwned 1
notebook_preinstall_done:
  SetRegView lastused
  ${EnableX64FSRedirection}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${DisableX64FSRedirection}
  SetRegView 64
  IfFileExists "$SYSDIR\notebook-cli.cmd" 0 notebook_install_system_cli
  StrCmp $NotebookCliWasOwned 1 0 notebook_postinstall_conflict
  nsExec::ExecToStack '"$SYSDIR\fc.exe" /b "$SYSDIR\notebook-cli.cmd" "$PLUGINSDIR\notebook-cli-system32.previous.cmd"'
  Pop $0
  Pop $1
  StrCmp $0 0 notebook_install_system_cli notebook_postinstall_conflict
notebook_install_system_cli:
  ClearErrors
  CopyFiles /SILENT "$INSTDIR\notebook-cli-system32.cmd" "$SYSDIR\notebook-cli.cmd"
  IfErrors notebook_install_rollback
  ClearErrors
  WriteRegStr HKLM "SOFTWARE\notebook\CLI" "InstallDir" "$INSTDIR"
  IfErrors notebook_install_rollback
  Goto notebook_cli_installed
notebook_postinstall_conflict:
  SetRegView lastused
  ${EnableX64FSRedirection}
  MessageBox MB_OK|MB_ICONSTOP "System32 notebook-cli.cmd changed during installation. It was preserved."
  Abort
notebook_install_rollback:
  ${DisableX64FSRedirection}
  SetRegView 64
  StrCmp $NotebookCliWasOwned 1 notebook_restore_previous_shim notebook_remove_new_shim
notebook_restore_previous_shim:
  IfFileExists "$SYSDIR\notebook-cli.cmd" 0 notebook_registry_rollback_done
  nsExec::ExecToStack '"$SYSDIR\fc.exe" /b "$SYSDIR\notebook-cli.cmd" "$INSTDIR\notebook-cli-system32.cmd"'
  Pop $0
  Pop $1
  StrCmp $0 0 notebook_copy_previous_shim notebook_registry_rollback_done
notebook_copy_previous_shim:
  CopyFiles /SILENT "$PLUGINSDIR\notebook-cli-system32.previous.cmd" "$SYSDIR\notebook-cli.cmd"
  Goto notebook_registry_rollback_done
notebook_remove_new_shim:
  IfFileExists "$SYSDIR\notebook-cli.cmd" 0 notebook_registry_rollback_done
  nsExec::ExecToStack '"$SYSDIR\fc.exe" /b "$SYSDIR\notebook-cli.cmd" "$INSTDIR\notebook-cli-system32.cmd"'
  Pop $0
  Pop $1
  StrCmp $0 0 notebook_delete_new_shim notebook_registry_rollback_done
notebook_delete_new_shim:
  Delete "$SYSDIR\notebook-cli.cmd"
notebook_registry_rollback_done:
  SetRegView lastused
  ${EnableX64FSRedirection}
  MessageBox MB_OK|MB_ICONSTOP "Could not record System32 notebook-cli ownership; the previous owned shim was restored when unchanged."
  Abort
notebook_cli_installed:
  SetRegView lastused
  ${EnableX64FSRedirection}

  IfFileExists "$SMPROGRAMS\notebook.lnk" notebook_check_start_shortcut
  CreateShortcut "$SMPROGRAMS\notebook.lnk" "$INSTDIR\notebook.exe" "" "$INSTDIR\notebook.exe" 0
notebook_check_start_shortcut:
  !insertmacro IsShortcutTarget "$SMPROGRAMS\notebook.lnk" "$INSTDIR\notebook.exe"
  Pop $0
  ${If} $0 = 1
    !insertmacro IsShortcutTarget "$SMPROGRAMS\笔记本.lnk" "$INSTDIR\notebook.exe"
    Pop $0
    ${If} $0 = 1
      Delete "$SMPROGRAMS\笔记本.lnk"
    ${EndIf}
  ${EndIf}
  IfFileExists "$DESKTOP\notebook.lnk" notebook_check_desktop_shortcut
  CreateShortcut "$DESKTOP\notebook.lnk" "$INSTDIR\notebook.exe" "" "$INSTDIR\notebook.exe" 0
notebook_check_desktop_shortcut:
  !insertmacro IsShortcutTarget "$DESKTOP\notebook.lnk" "$INSTDIR\notebook.exe"
  Pop $0
  ${If} $0 = 1
    !insertmacro IsShortcutTarget "$DESKTOP\笔记本.lnk" "$INSTDIR\notebook.exe"
    Pop $0
    ${If} $0 = 1
      Delete "$DESKTOP\笔记本.lnk"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${DisableX64FSRedirection}
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\notebook\CLI" "InstallDir"
  StrCmp $0 "$INSTDIR" notebook_cli_uninstall_owned notebook_cli_uninstall_shortcuts
notebook_cli_uninstall_owned:
  IfFileExists "$INSTDIR\notebook-cli-system32.cmd" 0 notebook_cli_remove_owner
  IfFileExists "$SYSDIR\notebook-cli.cmd" 0 notebook_cli_remove_owner
  nsExec::ExecToStack '"$SYSDIR\fc.exe" /b "$SYSDIR\notebook-cli.cmd" "$INSTDIR\notebook-cli-system32.cmd"'
  Pop $0
  Pop $1
  StrCmp $0 0 0 notebook_cli_remove_owner
  Delete "$SYSDIR\notebook-cli.cmd"
notebook_cli_remove_owner:
  DeleteRegKey HKLM "SOFTWARE\notebook\CLI"
notebook_cli_uninstall_shortcuts:
  SetRegView lastused
  ${EnableX64FSRedirection}
  !insertmacro IsShortcutTarget "$SMPROGRAMS\notebook.lnk" "$INSTDIR\notebook.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$SMPROGRAMS\notebook.lnk"
  ${EndIf}
  !insertmacro IsShortcutTarget "$SMPROGRAMS\笔记本.lnk" "$INSTDIR\notebook.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$SMPROGRAMS\笔记本.lnk"
  ${EndIf}
  !insertmacro IsShortcutTarget "$DESKTOP\notebook.lnk" "$INSTDIR\notebook.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$DESKTOP\notebook.lnk"
  ${EndIf}
  !insertmacro IsShortcutTarget "$DESKTOP\笔记本.lnk" "$INSTDIR\notebook.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$DESKTOP\笔记本.lnk"
  ${EndIf}
!macroend
