// Render exactly one pass of the clip. The playhead never depends on GPU speed.
// One transferred frame at a time bounds memory, even during a long export.
export async function renderMovie(canvas,seconds,draw,signal,report) {
  const fps=24, frames=Math.max(2,Math.round(seconds*fps));
  const copy=document.createElement('canvas');
  copy.width=canvas.width; copy.height=canvas.height;
  const ctx=copy.getContext('2d',{alpha:false,willReadFrequently:true});
  const worker=new Worker('./encode-worker.js');
  const send=(payload,transfer=[])=>new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const stop=()=>end(signal.reason);
    const timer=setTimeout(()=>end(Error('Encoder timed out')),45000);
    function end(error,value){
      clearTimeout(timer);
      signal.removeEventListener('abort',stop);
      if(error)reject(error);else resolve(value);
    }
    signal.addEventListener('abort',stop,{once:true});
    worker.onerror=e=>end(Error(e.message||'Video encoder failed'));
    worker.onmessage=({data})=>end(data.error?Error(data.error):null,data);
    worker.postMessage(payload,transfer);
  });
  try{
    await send({width:copy.width,height:copy.height,fps,longClip:seconds>20});
    for(let i=0;i<frames;i++){
      signal.throwIfAborted();
      draw(i,frames);
      ctx.drawImage(canvas,0,0);
      const pixels=ctx.getImageData(0,0,copy.width,copy.height).data;
      await send(pixels,[pixels.buffer]);
      report(i+1,frames);
    }
    const bytes=await send('finish');
    if(bytes.length<100 || String.fromCharCode(...bytes.slice(4,8))!=='ftyp')throw Error('Incomplete movie');
    return bytes;
  }finally{worker.terminate();copy.width=copy.height=1;}
}
