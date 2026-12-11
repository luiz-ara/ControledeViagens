@echo off
echo Parando servicos...

REM Encontrar e encerrar processos do backend C#
for /f "tokens=2" %%a in ('tasklist ^| findstr /i "dotnet"') do (
    taskkill /pid %%a /f >nul 2>&1
)

REM Encontrar e encerrar processos do frontend (Vite/Node)
for /f "tokens=2" %%a in ('tasklist ^| findstr /i "node"') do (
    taskkill /pid %%a /f >nul 2>&1
)

echo Servicos parados com sucesso!