@echo off

REM Iniciar o Backend
start cmd /k "cd backend && npx tsc && node dist/index.js"

REM Pequena pausa para o backend iniciar (opcional, ajuste conforme necessário)
timeout /t 5

REM Iniciar o Frontend
start cmd /k "cd frontend && npm run dev"

echo Ambos os serviços foram iniciados.
