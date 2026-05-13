#!/bin/bash
BOOTSTRAP="/root/kim/freelang-v11/bootstrap.js"
DIR="/root/kim/bicycle-club"
LOG="/tmp/bicycle-club.log"
PID="/tmp/bicycle-club.pid"

cd "$DIR"
nohup node "$BOOTSTRAP" run app/server.fl >> "$LOG" 2>&1 &
echo $! > "$PID"
echo "🚴 bicycle-club 시작됨 (PID: $(cat $PID))"
echo "   http://localhost:30320"
echo "   로그: $LOG"
