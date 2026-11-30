<#
.SYNOPSIS
    Runs the existing build/test checks for the selected application(s).
.EXAMPLE
    .\scripts\check.ps1 -Scope mobile
.EXAMPLE
    .\scripts\check.ps1 -Scope all -Install -Docker
#>
param(
    [ValidateSet("backend", "frontend", "mobile", "all")]
    [string]$Scope = "all",
    [switch]$Install,
    [switch]$Docker
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$npm = if ($env:OS -eq "Windows_NT") { "npm.cmd" } else { "npm" }

function Invoke-Check {
    param([string]$Command, [string[]]$Arguments)
    Write-Host "> $Command $($Arguments -join ' ')"
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command failed with exit code $LASTEXITCODE."
    }
}

Push-Location $root
try {
    if ($Scope -in @("backend", "all")) {
        Invoke-Check "dotnet" @("build", "DocumentManagementSystem.sln")
        Invoke-Check "dotnet" @("test", "DocumentManagementSystem.sln", "--no-build", "--filter", "Category!=Integration")
    }

    foreach ($app in @("frontend", "mobile")) {
        if ($Scope -notin @($app, "all")) { continue }
        Push-Location (Join-Path $root $app)
        try {
            if ($Install) { Invoke-Check $npm @("ci") }
            if (-not (Test-Path "node_modules")) {
                throw "Missing $app dependencies. Run again with -Install."
            }
            if ($app -eq "mobile") { Invoke-Check $npm @("run", "typecheck") }
            Invoke-Check $npm @("test")
            $build = if ($app -eq "mobile") { "export:android" } else { "build" }
            Invoke-Check $npm @("run", $build)
        }
        finally { Pop-Location }
    }

    if ($Docker) {
        Invoke-Check "docker" @("compose", "-f", "docker-compose.yml", "config", "--quiet")
        Invoke-Check "docker" @("compose", "-f", "docker-compose.yml", "build")
    }
    Write-Host "Checks passed ($Scope). Device and end-to-end checks are separate."
}
catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
finally { Pop-Location }
