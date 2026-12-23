#!/bin/bash
set -e
cd "$(dirname "$0")"
export COPYFILE_DISABLE=1
if [ ! -x .venv/bin/python ]; then
  if ! command -v python3.12 >/dev/null; then
    echo 'Hãy cài Python 3.12 từ python.org rồi mở lại tệp này.'
    exit 1
  fi
  python3.12 -m venv .venv
  find .venv -name '._*' -delete 2>/dev/null || true
fi
if [ ! -f .venv/installed ] || [ requirements.txt -nt .venv/installed ]; then
  find .venv -name '._*' -delete 2>/dev/null || true
  .venv/bin/python -m pip install -r requirements.txt
  find .venv -name '._*' -delete 2>/dev/null || true
  touch .venv/installed
fi
echo "HoangLab mở tại http://127.0.0.1:8000. Để dừng, nhấn Control+C."
(sleep 3; open http://127.0.0.1:8000) &
exec .venv/bin/python run.py
