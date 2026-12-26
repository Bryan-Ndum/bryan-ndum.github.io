param([Parameter(Mandatory)][string]$Group,[Parameter(Mandatory)][string]$OutputFile)
$ErrorActionPreference = 'Stop'
Get-ADGroupMember -Identity $Group |
    Select-Object @{Name='Account';Expression={$_.SamAccountName}},@{Name='Group';Expression={$Group}},@{Name='Status';Expression={'Direct member'}} |
    Export-Csv -Path $OutputFile -Encoding UTF8 -NoTypeInformation -NoClobber
