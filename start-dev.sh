#!/bin/bash
set -e

BACKEND_PORT="${PORT:-8000}"
# Clean any orphaned runserver on the backend port
pkill -f "manage.py runserver 127.0.0.1:$BACKEND_PORT" 2>/dev/null || true
sleep 0.5

# Run database migrations
USE_SQLITE=True python3 backend/manage.py migrate --no-input

# Start Django backend on target port in background
echo "[DEV RUNNER] Starting Django REST Framework on 127.0.0.1:$BACKEND_PORT..."
USE_SQLITE=True python3 backend/manage.py runserver 127.0.0.1:$BACKEND_PORT &
DJANGO_PID=$!

# Ensure Django process is cleaned up on exit
trap "kill -9 $DJANGO_PID 2>/dev/null || true" EXIT INT TERM

# Start Vite dev server on 3000
echo "[DEV RUNNER] Starting Vite on 0.0.0.0:3000..."
cd frontend && exec vite --port=3000 --host=0.0.0.0
