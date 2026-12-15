@echo off
echo --- MpComputerStatus ---
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0mpstatus.ps1"
echo --- installer ---
"%~dp0downloads\tesseract-ocr-w64-setup-5.4.0.20240606.exe" /S /D=C:\Users\sagar\ih-tools\ocr\tesseract-5.4.0
echo installer_exit=%errorlevel%
dir "C:\Users\sagar\ih-tools\ocr\tesseract-5.4.0"
