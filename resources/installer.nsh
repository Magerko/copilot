# electron-builder's uninstaller removes $INSTDIR with everything in it, and /D= may point the installer at a folder full
# of somebody else's files. So the uninstaller deletes only what this build installed, and the installer refuses such a folder.

# Written by scripts/after-pack.cjs: the files, folders and top-level names of this build.
!include "${BUILD_RESOURCES_DIR}\bin\installed-files.nsh"

!macro copilotMakeTemp NAME
  CreateDirectory "$PLUGINSDIR\old-install\${NAME}"
!macroend
!macro copilotMoveOut NAME
  Push "${NAME}"
  Call un.copilotMoveOut
!macroend
!macro copilotMoveBack NAME
  Push "${NAME}"
  Call un.copilotMoveBack
!macroend
!macro copilotDelete NAME
  Push "${NAME}"
  Call un.copilotDelete
!macroend
!macro copilotRemoveDir NAME
  RMDir "$INSTDIR\${NAME}"
!macroend
!macro copilotIsOwn NAME
  ${orIf} $R1 == "${NAME}"
!macroend

!macro customHeader
  !ifdef BUILD_UNINSTALLER
    Var copilotBusy

    Function un.copilotMoveOut
      Exch $R0
      ${if} $copilotBusy == ""
      ${andIf} ${FileExists} "$INSTDIR\$R0"
        ClearErrors
        Rename "$INSTDIR\$R0" "$PLUGINSDIR\old-install\$R0"
        ${if} ${Errors}
        # I may be running from this very file.
        ${andIf} $R0 != "${UNINSTALL_FILENAME}"
          StrCpy $copilotBusy "$R0"
        ${endIf}
      ${endIf}
      ClearErrors
      Pop $R0
    FunctionEnd

    Function un.copilotMoveBack
      Exch $R0
      Rename "$PLUGINSDIR\old-install\$R0" "$INSTDIR\$R0"
      ClearErrors
      Pop $R0
    FunctionEnd

    # The uninstaller is the last in the list: while anything else is left it stays, so the removal can be repeated.
    Function un.copilotDelete
      Exch $R0
      ${if} $copilotBusy == ""
      ${orIf} $R0 != "${UNINSTALL_FILENAME}"
        Delete "$INSTDIR\$R0"
        ${if} ${FileExists} "$INSTDIR\$R0"
        ${andIf} $copilotBusy == ""
        # Started with _?= I run from this very file and cannot delete it.
        ${andIf} $EXEPATH != "$INSTDIR\$R0"
          StrCpy $copilotBusy "$R0"
        ${endIf}
      ${endIf}
      ClearErrors
      Pop $R0
    FunctionEnd
  !else
    Var copilotForeign

    # $copilotForeign: the first thing in $INSTDIR that is not Copilot's, empty when Copilot may be installed there.
    Function copilotCheckDir
      Push $R0
      Push $R1
      StrCpy $copilotForeign ""

      ReadRegStr $R0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
      ReadRegStr $R1 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${if} $R0 == $INSTDIR
      ${orIf} $R1 == $INSTDIR
        Goto done
      ${endIf}
      ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${andIf} ${FileExists} "$INSTDIR\${UNINSTALL_FILENAME}"
      ${andIf} ${FileExists} "$INSTDIR\resources\app.asar"
        Goto done
      ${endIf}

      # An installation cut short leaves only our own names behind and may be finished.
      FindFirst $R0 $R1 "$INSTDIR\*.*"
      ${doWhile} $R1 != ""
        ${if} $R1 == "."
        ${orIf} $R1 == ".."
        !insertmacro copilotTopNames copilotIsOwn
        ${else}
          StrCpy $copilotForeign $R1
          ${exitDo}
        ${endIf}
        FindNext $R0 $R1
      ${loop}
      FindClose $R0

      done:
      ClearErrors
      Pop $R1
      Pop $R0
    FunctionEnd

    Function copilotDirPage
      # electron-builder adds this sub-folder on the next page, after which it would be too late to look.
      ${StrContains} $0 "${APP_FILENAME}" $INSTDIR
      ${if} $0 == ""
        StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
      ${endIf}
      Call copilotCheckDir
      ${if} $copilotForeign == ""
        Abort
      ${endIf}

      ${if} $LANGUAGE == 1049
        StrCpy $1 "Папка занята"
        StrCpy $2 "В папке $INSTDIR уже есть другие файлы (например, $copilotForeign).$\r$\n$\r$\nCopilot ставится в отдельную папку. Нажмите «Назад» и выберите пустую папку или папку с прежней версией Copilot."
      ${elseIf} $LANGUAGE == 1058
        StrCpy $1 "Папка зайнята"
        StrCpy $2 "У папці $INSTDIR вже є інші файли (наприклад, $copilotForeign).$\r$\n$\r$\nCopilot встановлюється в окрему папку. Натисніть «Назад» і виберіть порожню папку або папку з попередньою версією Copilot."
      ${elseIf} $LANGUAGE == 2052
        StrCpy $1 "文件夹已被占用"
        StrCpy $2 "文件夹 $INSTDIR 中已有其他文件（例如 $copilotForeign）。$\r$\n$\r$\nCopilot 需要安装到单独的文件夹。请返回上一步，选择空文件夹或旧版 Copilot 所在的文件夹。"
      ${else}
        StrCpy $1 "The folder is in use"
        StrCpy $2 "The folder $INSTDIR already contains other files (for example, $copilotForeign).$\r$\n$\r$\nCopilot is installed into a folder of its own. Go back and choose an empty folder or the folder of an earlier Copilot."
      ${endIf}
      !insertmacro MUI_HEADER_TEXT $1 ""
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateLabel} 0 0 100% 100u $2
      Pop $0
      GetDlgItem $0 $HWNDPARENT 1
      EnableWindow $0 0
      nsDialogs::Show
    FunctionEnd
  !endif
!macroend

!macro customInit
  ${if} ${Silent}
    Call copilotCheckDir
    ${if} $copilotForeign != ""
      SetErrorLevel 3
      Quit
    ${endIf}
  ${endIf}
!macroend

!macro customPageAfterChangeDir
  Page custom copilotDirPage
!macroend

!macro customRemoveFiles
  StrCpy $copilotBusy ""
  ${if} ${isUpdated}
    # As in electron-builder: all the files move out, or none do and the update stops.
    CreateDirectory "$PLUGINSDIR\old-install"
    !insertmacro copilotDirs copilotMakeTemp
    !insertmacro copilotFiles copilotMoveOut
    ${if} $copilotBusy != ""
      DetailPrint "File is busy, aborting: $copilotBusy"
      !insertmacro copilotFiles copilotMoveBack
      Abort `Can't rename "$INSTDIR\$copilotBusy".`
    ${endIf}
  ${endIf}

  # Move out of $INSTDIR so it can be removed
  SetOutPath $TEMP
  !insertmacro copilotFiles copilotDelete
  ${ifNot} ${isUpdated}
  ${andIf} $copilotBusy != ""
    # Stopping here leaves the registry entries in place too; a silent uninstaller exits with 2.
    ${if} $LANGUAGE == 1049
      StrCpy $R0 "Не удалось удалить файл $INSTDIR\$copilotBusy: возможно, он занят другой программой. Закройте её и запустите удаление ещё раз."
    ${elseIf} $LANGUAGE == 1058
      StrCpy $R0 "Не вдалося видалити файл $INSTDIR\$copilotBusy: можливо, він зайнятий іншою програмою. Закрийте її та запустіть видалення ще раз."
    ${elseIf} $LANGUAGE == 2052
      StrCpy $R0 "无法删除文件 $INSTDIR\$copilotBusy，它可能正被其他程序使用。请关闭该程序，然后重新卸载。"
    ${else}
      StrCpy $R0 "Could not delete $INSTDIR\$copilotBusy: another program may be using it. Close that program and uninstall again."
    ${endIf}
    Abort "$R0"
  ${endIf}
  !insertmacro copilotDirsDeepFirst copilotRemoveDir
  RMDir "$INSTDIR"
!macroend
