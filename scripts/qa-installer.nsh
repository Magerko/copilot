# electron-builder names the installation folder after the .exe, and a QA build keeps the .exe name of a release.
!undef APP_FILENAME
!define APP_FILENAME "Copilot QA"
!include "${BUILD_RESOURCES_DIR}\installer.nsh"
