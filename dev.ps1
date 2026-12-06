Add-Type -AssemblyName System.Windows.Forms
Start-Sleep -Milliseconds 300
[System.Windows.Forms.SendKeys]::SendWait("^+5")
Start-Sleep -Seconds 1
[System.Windows.Forms.SendKeys]::SendWait("cd backend{ENTER}")
[System.Windows.Forms.SendKeys]::SendWait("npm run dev{ENTER}")
[System.Windows.Forms.SendKeys]::SendWait("+x")
Set-Location frontend
npm run dev
