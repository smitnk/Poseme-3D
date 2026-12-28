import json,subprocess,pathlib
d=pathlib.Path('touch-demo')
f=json.loads((d/'sequence.json').read_text())
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','15','-vcodec','mjpeg','-i','-','-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','16','-movflags','+faststart','Touch-Pose-Demo.mp4'],stdin=subprocess.PIPE)
for name in f:p.stdin.write((d/name).read_bytes())
p.stdin.close()
assert p.wait()==0
