// Local WebAssembly encoder. Each export uses a fresh worker and filesystem.
importScripts('./lib/h264.js');
let encoder;
self.onmessage=async ({data})=>{
  try {
    if(data.width){
      encoder=await HME.createH264MP4Encoder();
      encoder.width=data.width;
      encoder.height=data.height;
      encoder.frameRate=data.fps;
      encoder.speed=7;
      // Avoid rate control starving the opening keyframe of short clips.
      encoder.kbps=data.longClip?2400:0;
      encoder.quantizationParameter=22;
      encoder.groupOfPictures=data.fps;
      encoder.initialize();
    } else if(data==='finish') {
      encoder.finalize();
      const file=encoder.FS.readFile(encoder.outputFilename);
      encoder.delete();
      self.postMessage(file,[file.buffer]);
      return;
    } else encoder.addFrameRgba(data);
    self.postMessage('ready');
  }catch(e){ self.postMessage({error:String(e)}); }
};
