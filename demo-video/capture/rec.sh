#!/bin/zsh
# rec.sh start <udid> <name>  |  rec.sh stop <name>
cd "${0:A:h}/.."
case $1 in
  start) xcrun simctl io "$2" recordVideo --codec=h264 --force "raw/$3.mp4" > "work/rec-$3.log" 2>&1 &
         echo $! > "work/rec-$3.pid"; sleep 1.5; echo "recording $3 (pid $(cat work/rec-$3.pid))" ;;
  stop)  kill -INT "$(cat work/rec-$2.pid)"; for i in {1..40}; do kill -0 "$(cat work/rec-$2.pid)" 2>/dev/null || break; sleep 0.25; done
         ls -la "raw/$2.mp4"; tail -2 "work/rec-$2.log" ;;
esac
