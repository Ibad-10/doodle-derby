import { useEffect, useRef, useState } from 'react'
import { hushMusic, solo } from './game'

type Take = { recorder?: MediaRecorder; stream?: MediaStream; timer?: number; frame?:number;context?:AudioContext;parts: Blob[] }
function stop(take: Take) {
  clearTimeout(take.timer)
  if(take.frame)cancelAnimationFrame(take.frame)
  if (take.recorder?.state === 'recording') take.recorder.stop()
  take.stream?.getTracks().forEach((track) => track.stop())
  hushMusic(false)
}

// Mono PCM keeps the edited take local and playable without a second lossy encode.
async function level(context:AudioContext,blob:Blob,limit:number){
  const buffer=await context.decodeAudioData(await blob.arrayBuffer())
  const samples=buffer.getChannelData(0)
  let peak=0
  for(const v of samples)peak=Math.max(peak,Math.abs(v))
  if(peak<.001)return
  const threshold=peak*.055
  const padding=Math.floor(buffer.sampleRate*.045)
  let first=0,last=samples.length
  while(first<last&&Math.abs(samples[first])<threshold)first++
  while(last>first&&Math.abs(samples[last-1])<threshold)last--
  first=Math.max(0,first-padding)
  last=Math.min(samples.length,last+padding,first+limit*buffer.sampleRate)
  const size=(last-first)*2
  const wav=new DataView(new ArrayBuffer(44+size))
  const write=(offset:number,text:string)=>{for(let i=0;i<text.length;i++)wav.setUint8(offset+i,text.charCodeAt(i))}
  write(0,'RIFF')
  wav.setUint32(4,size+36,true)
  write(8,'WAVEfmt ')
  wav.setUint32(16,16,true)
  wav.setUint16(20,1,true)
  wav.setUint16(22,1,true)
  wav.setUint32(24,buffer.sampleRate,true)
  wav.setUint32(28,buffer.sampleRate*2,true)
  wav.setUint16(32,2,true)
  wav.setUint16(34,16,true)
  write(36,'data')
  wav.setUint32(40,size,true)
  for(let i=first;i<last;i++)wav.setInt16(44+2*(i-first),samples[i]*.9/peak*32767,true)
  return new Blob([wav.buffer],{type:'audio/wav'})
}

export function VoiceNote({ keep }: { keep: (clip?: Blob) => void }) {
  const active = useRef<Take | undefined>(undefined)
  const [clip, setClip] = useState<Blob>()
  const [phase, set] = useState('idle')
  const [seconds,choose]=useState(5)
  const [count,setCount]=useState(3)
  const meter=useRef<HTMLMeterElement>(null)
  const ring=useRef<HTMLSpanElement>(null)
  const hint = 'Only in memory on this device. Never uploaded.'
  useEffect(
    () => () => {
      const take = active.current
      active.current = undefined
      if (take){stop(take);void take.context?.close()}
    },
    [],
  )
  function release() {
    const take = active.current
    if (!take) return
    if (take.recorder?.state!=='recording') {
      active.current = undefined
      void take.context?.close()
      set('idle')
    }else set('processing')
    stop(take)
  }
  async function begin() {
    if (active.current) return
    const take: Take = { parts: [] }
    active.current = take
    set('asking')
    try {
      const context=take.context=new AudioContext()
      void context.resume()
      const stream = (take.stream = await navigator.mediaDevices.getUserMedia({ audio: true }))
      if (active.current !== take) {
        stop(take)
        return
      }
      const recorder = (take.recorder = new MediaRecorder(stream))
      const input=context.createMediaStreamSource(stream),analyser=context.createAnalyser()
      analyser.fftSize=512
      input.connect(analyser)
      const data=new Float32Array(analyser.fftSize)
      recorder.ondataavailable = (e) => {
        if (e.data.size) take.parts.push(e.data)
      }
      recorder.onstop = async () => {
        if (active.current !== take) return
        stop(take)
        const blob = new Blob(take.parts, { type: recorder.mimeType })
        const edited=blob.size?await level(context,blob,seconds).catch(()=>undefined):undefined
        if(active.current!==take)return
        active.current=undefined
        void context.close()
        if (!edited) {
          set('empty')
          return
        }
        setClip(edited)
        set('review')
      }
      hushMusic(true)
      function countdown(n:number){
        if(active.current!==take)return
        if(n){
          set('ready')
          setCount(n)
          take.timer=window.setTimeout(()=>countdown(n-1),1000)
          return
        }
        try{recorder.start()}catch{release();set('denied');return}
        set('recording')
        const started=performance.now()
        function tick(){
          analyser.getFloatTimeDomainData(data)
          if(meter.current)meter.current.value=Math.min(1,Math.sqrt(data.reduce((sum,x)=>sum+x*x,0)/data.length)*6)
          const remaining=Math.max(0,1-(performance.now()-started)/(seconds*1000))
          if(ring.current)ring.current.style.setProperty('--remaining',`${remaining*360}deg`)
          setCount(Math.ceil(remaining*seconds))
          take.frame=requestAnimationFrame(tick)
        }
        tick()
        take.timer=window.setTimeout(release,seconds*1000)
      }
      countdown(3)
    } catch {
      stop(take)
      void take.context?.close()
      if (active.current === take) {
        active.current = undefined
        set('denied')
      }
    }
  }
  return (
    <div className="voice-note">
      <strong>Give your racer a voice</strong>
      {clip ? (
        <div>
          <button disabled={phase==='listening'} onClick={async()=>{
            const restore=phase
            set('listening')
            await solo({recorded:clip})
            set(restore)
          }}>Listen</button>
          {phase === 'kept' ? (
            <b>Saved for the podium!</b>
          ) : (
            <button
              disabled={phase==='listening'} onClick={() => {
                keep(clip)
                set('kept')
              }}
            >
              Use it
            </button>
          )}
          <button
            disabled={phase==='listening'} onClick={() => {
              keep()
              setClip(undefined)
              set('idle')
            }}
          >
            Record again
          </button>
        </div>
      ) : phase==='asking'?<span>Allow microphone access...</span>
        :phase==='processing'?<span>Trimming...</span>
        :phase==='recording'||phase==='ready'?<div className="taking">
          <span className="take-ring" ref={ring}><b>{count}</b></span>
          {phase==='recording'?<meter ref={meter} min={0} max={1} aria-label="Microphone level"/>:<b>Get ready!</b>}
          <button onClick={release}>{phase==='ready'?'Cancel':'Stop'}</button>
        </div>:<>
          <div className="durations">{[3,5,10].map(n=><button key={n} aria-pressed={seconds===n} onClick={()=>choose(n)}>{n} s</button>)}</div>
          <button title={hint} aria-describedby="voice-hint" onClick={begin}>Record now</button>
        </>}
      <small id="voice-hint" role="status">
        {phase === 'denied'
          ? 'No microphone? Your racer can use its own sound. '
          : phase === 'empty'
            ? 'I could not hear that. Try again closer to the microphone. '
            : ''}
        {hint}
      </small>
    </div>
  )
}
