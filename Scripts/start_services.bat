@echo off
echo Iniciando servicos...

REM Iniciar o Backend C#
start cmd /k "cd backend_csharp\ControleViagensAPI && dotnet run"

REM Pequena pausa para o backend iniciar
timeout /t 5

REM Iniciar o Frontend
start cmd /k "cd frontend && npm run dev"

echo Servicos iniciados com sucesso!